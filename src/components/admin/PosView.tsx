import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Barcode,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Percent,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Ticket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  Branch,
  CartDiscountType,
  Invoice,
  LineItem,
  LoyaltyCustomer,
  PosTerminal,
  Product,
  ProductVariant,
  StaffAccount,
  StoreSettings,
  filterBranchesForStaff,
  filterTerminalsForStaff,
  getEffectivePrice,
  getProductPriceRange,
  getStaffAllowedBranchIds,
  getStaffAllowedTerminalIds,
  getVariantEffectivePrice,
} from '../../types';
import { ProductImage } from '../ProductImage';
import { apiRequest } from '../../lib/api';
import { DailySalesReportPanel } from './DailySalesReportPanel';

interface PosViewProps {
  products: Product[];
  loyaltyCustomers: LoyaltyCustomer[];
  branches?: Branch[];
  posTerminals?: PosTerminal[];
  currentUser?: StaffAccount | null;
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onCheckoutSuccess: (invoice: Invoice) => void;
  onSelectInvoice?: (invoice: Invoice) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface AppliedCouponState {
  code: string;
  type: 'percent' | 'fixed' | string;
  value: number;
  minOrderAmount: number;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1280, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio restriction
  }
}

export function PosView({
  products,
  loyaltyCustomers,
  branches = [],
  posTerminals = [],
  currentUser = null,
  settings,
  getToken,
  onCheckoutSuccess,
  onSelectInvoice,
  onNotify,
}: PosViewProps) {
  const activeBranches = useMemo(() => branches.filter((b) => b.active), [branches]);
  const allowedBranchIds = useMemo(
    () => getStaffAllowedBranchIds(currentUser, posTerminals),
    [currentUser, posTerminals]
  );
  const allowedTerminalIds = useMemo(
    () => getStaffAllowedTerminalIds(currentUser),
    [currentUser]
  );
  const permittedBranches = useMemo(
    () => filterBranchesForStaff(currentUser, activeBranches, posTerminals),
    [currentUser, activeBranches, posTerminals]
  );
  const isBranchLocked = allowedBranchIds.length > 0 && permittedBranches.length <= 1;

  const [selectedBranchId, setSelectedBranchId] = useState<number>(
    () =>
      permittedBranches.find((b) => b.isMain)?.id ||
      permittedBranches[0]?.id ||
      0
  );

  useEffect(() => {
    if (permittedBranches.length === 0) {
      if (selectedBranchId !== 0) setSelectedBranchId(0);
      return;
    }
    if (!permittedBranches.some((b) => b.id === selectedBranchId)) {
      setSelectedBranchId(
        permittedBranches.find((b) => b.isMain)?.id || permittedBranches[0].id
      );
    }
  }, [permittedBranches, selectedBranchId]);

  const permittedTerminals = useMemo(
    () => filterTerminalsForStaff(currentUser, posTerminals).filter((t) => t.active),
    [currentUser, posTerminals]
  );

  const branchTerminals = useMemo(
    () =>
      permittedTerminals.filter(
        (t) => !selectedBranchId || t.branchId === selectedBranchId
      ),
    [permittedTerminals, selectedBranchId]
  );
  const isTerminalLocked = allowedTerminalIds.length > 0 && branchTerminals.length <= 1;

  const [selectedTerminalId, setSelectedTerminalId] = useState<number>(
    () => branchTerminals[0]?.id || 0
  );

  useEffect(() => {
    if (branchTerminals.length === 0) {
      if (selectedTerminalId !== 0) setSelectedTerminalId(0);
      return;
    }
    if (!branchTerminals.some((t) => t.id === selectedTerminalId)) {
      setSelectedTerminalId(branchTerminals[0].id);
    }
  }, [branchTerminals, selectedTerminalId]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || null,
    [branches, selectedBranchId]
  );
  const selectedTerminal = useMemo(
    () => posTerminals.find((t) => t.id === selectedTerminalId) || null,
    [posTerminals, selectedTerminalId]
  );

  const getBranchProductStock = (p: Product, branchId: number): number => {
    if (!branchId || !p.branchStocks || p.branchStocks.length === 0) {
      return p.stock;
    }
    return p.branchStocks
      .filter((bs) => bs.branchId === branchId)
      .reduce((sum, bs) => sum + Math.max(0, bs.stock || 0), 0);
  };

  const getBranchVariantStock = (
    p: Product,
    v: ProductVariant,
    branchId: number
  ): number => {
    if (!branchId || !p.branchStocks || p.branchStocks.length === 0) {
      return v.stock;
    }
    const matched = p.branchStocks.filter(
      (bs) =>
        bs.branchId === branchId &&
        (v.id ? bs.variantId === v.id : bs.variantId === 0)
    );
    if (matched.length === 0) return 0;
    return matched.reduce((sum, bs) => sum + Math.max(0, bs.stock || 0), 0);
  };

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanningLookup, setScanningLookup] = useState(false);
  const [lastScanned, setLastScanned] = useState<{
    product: Product;
    variant?: ProductVariant;
  } | null>(null);
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const [dailyReportOpen, setDailyReportOpen] = useState(false);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  const [cart, setCart] = useState<LineItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Cart-level manual discount (% or fixed)
  const [discountType, setDiscountType] = useState<CartDiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState<number>(0);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  // Loyalty redemption state
  const [redeemPoints, setRedeemPoints] = useState<number>(0);

  const [paymentMethod, setPaymentMethod] = useState<
    'نقدي (كاش)' | 'بطاقة بنكية' | 'تحويل بنكي' | 'محفظة إلكترونية'
  >('نقدي (كاش)');
  const [submitting, setSubmitting] = useState(false);

  const matchedLoyaltyCustomer = useMemo(() => {
    const clean = customerPhone.replace(/\s+/g, '').trim();
    if (clean.length < 4) return null;
    return loyaltyCustomers.find((c) => c.phone === clean) || null;
  }, [customerPhone, loyaltyCustomers]);

  // Reset redeemed points if phone changes away from matched customer
  useEffect(() => {
    if (!matchedLoyaltyCustomer && redeemPoints > 0) {
      setRedeemPoints(0);
    } else if (matchedLoyaltyCustomer && redeemPoints > matchedLoyaltyCustomer.points) {
      setRedeemPoints(matchedLoyaltyCustomer.points);
    }
  }, [matchedLoyaltyCustomer, redeemPoints]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === 'الكل' || p.category === selectedCategory;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        Boolean(
          p.variants?.some(
            (v) =>
              v.size.toLowerCase().includes(q) ||
              v.color.toLowerCase().includes(q) ||
              (v.sku || '').toLowerCase().includes(q)
          )
        );
      return matchCat && matchQ;
    });
  }, [products, search, selectedCategory]);

  const handleBranchSwitch = (nextBranchId: number) => {
    if (isBranchLocked) return;
    if (!permittedBranches.some((b) => b.id === nextBranchId)) return;
    if (nextBranchId === selectedBranchId) return;
    if (cart.length > 0) {
      setCart([]);
      setAppliedCoupon(null);
      setRedeemPoints(0);
      setLastScanned(null);
      onNotify('تم إفراغ السلة تلقائياً لمزامنة مخزون الفرع الجديد', 'success');
    }
    setSelectedBranchId(nextBranchId);
  };

  const addProductToCart = (product: Product, explicitVariant?: ProductVariant) => {
    const variants = product.variants || [];
    const totalBranchStock = getBranchProductStock(product, selectedBranchId);
    if (!explicitVariant && variants.length > 1) {
      if (totalBranchStock <= 0) {
        onNotify(`نفدت كمية "${product.name}" في الفرع المحدد`, 'error');
        return;
      }
      setVariantPickerProduct(product);
      return;
    }

    const chosenVariant = explicitVariant ?? (variants.length === 1 ? variants[0] : undefined);
    const availableStock = chosenVariant
      ? getBranchVariantStock(product, chosenVariant, selectedBranchId)
      : totalBranchStock;

    if (availableStock <= 0) {
      onNotify(`نفدت كمية "${product.name}" للخيار المحدد في هذا الفرع`, 'error');
      return;
    }

    const targetSize = chosenVariant ? chosenVariant.size : product.size;
    const targetColor = chosenVariant ? chosenVariant.color : product.color;
    const targetVariantId = chosenVariant?.id;
    const unitPrice = chosenVariant
      ? getVariantEffectivePrice(chosenVariant, product)
      : getEffectivePrice(product);
    const originalPrice = chosenVariant ? chosenVariant.price : product.price;

    const existingInCart = cart.find(
      (i) =>
        i.id === product.id &&
        (i.variantId ?? null) === (targetVariantId ?? null) &&
        i.size === targetSize &&
        i.color === targetColor
    );
    if (existingInCart && existingInCart.qty >= availableStock) {
      onNotify('تجاوزت الكمية المتوفرة في المخزون', 'error');
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (i) =>
          i.id === product.id &&
          (i.variantId ?? null) === (targetVariantId ?? null) &&
          i.size === targetSize &&
          i.color === targetColor
      );
      if (existing) {
        if (existing.qty >= availableStock) {
          return prev;
        }
        return prev.map((i) =>
          i.id === product.id &&
          (i.variantId ?? null) === (targetVariantId ?? null) &&
          i.size === targetSize &&
          i.color === targetColor
            ? { ...i, qty: i.qty + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          variantId: targetVariantId,
          code: chosenVariant?.sku || product.code,
          barcode: product.barcode,
          name: product.name,
          category: product.category,
          size: targetSize,
          color: targetColor,
          colorHex: chosenVariant?.colorHex,
          price: unitPrice,
          originalPrice,
          qty: 1,
          imageUrl: product.imageUrl,
        },
      ];
    });
    setLastScanned({ product, variant: chosenVariant });
    playScanBeep();
  };

  const handleBarcodeLookup = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();

    let matchedVariant: ProductVariant | undefined;
    const localMatch = products.find((p) => {
      if (p.barcode.toLowerCase() === lower || p.code.toLowerCase() === lower) return true;
      const vm = p.variants?.find((v) => (v.sku || '').toLowerCase() === lower);
      if (vm) {
        matchedVariant = vm;
        return true;
      }
      return false;
    });

    if (localMatch) {
      addProductToCart(localMatch, matchedVariant);
      setBarcodeInput('');
      if (matchedVariant || !localMatch.variants || localMatch.variants.length <= 1) {
        onNotify(`تمت إضافة "${localMatch.name}" عبر الباركود`, 'success');
      }
      barcodeInputRef.current?.focus();
      return;
    }

    setScanningLookup(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{ product: Product }>(
        `/api/admin/pos/barcode/${encodeURIComponent(clean)}`,
        { token }
      );
      addProductToCart(res.product);
      setBarcodeInput('');
      if (!res.product.variants || res.product.variants.length <= 1) {
        onNotify(`تمت إضافة "${res.product.name}" عبر الباركود`, 'success');
      }
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'لم يتم العثور على منتج بهذا الباركود',
        'error'
      );
    } finally {
      setScanningLookup(false);
      barcodeInputRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!cameraModalOpen) return;
    let active = true;
    let stream: MediaStream | null = null;
    let timer: number | undefined;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('المتصفح لا يدعم الوصول إلى الكاميرا. استخدم الإدخال المباشر أو القارئ.');
        return;
      }
      try {
        setCameraStatus('جارٍ تشغيل الكاميرا...');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) {
          setCameraStatus(
            'الكاميرا تعمل — لكن متصفحك لا يدعم فك تشفير الباركود تلقائياً. يمكنك المسح السريع أدناه أو الكتابة يدوياً.'
          );
          return;
        }

        const detector = new BarcodeDetectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a'],
        });
        setCameraStatus('وجّه الكاميرا نحو باركود المنتج لإضافته فوراً...');

        const scanLoop = async () => {
          if (!active || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              const detected = barcodes[0].rawValue;
              setCameraModalOpen(false);
              handleBarcodeLookup(detected);
              return;
            }
          } catch {
            // Continue scanning
          }
          timer = window.setTimeout(scanLoop, 350);
        };
        timer = window.setTimeout(scanLoop, 400);
      } catch {
        setCameraStatus('تعذر تشغيل الكاميرا. تأكد من منح إذن الكاميرا أو اختر باركود للاختبار أدناه.');
      }
    }

    startCamera();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraModalOpen]);

  const updateQty = (
    productId: number,
    variantId: number | undefined,
    size: string,
    color: string,
    delta: number
  ) => {
    const prod = products.find((p) => p.id === productId);
    const matchedVariant =
      prod?.variants?.find(
        (v) =>
          (variantId !== undefined && v.id === variantId) ||
          (v.size === size && v.color === color)
      ) || null;
    const maxStock = prod
      ? matchedVariant
        ? getBranchVariantStock(prod, matchedVariant, selectedBranchId)
        : getBranchProductStock(prod, selectedBranchId)
      : 9999;

    const currentItem = cart.find(
      (item) =>
        item.id === productId &&
        (item.variantId ?? null) === (variantId ?? null) &&
        item.size === size &&
        item.color === color
    );
    if (!currentItem) return;

    const plannedQty = currentItem.qty + delta;
    if (prod && plannedQty > maxStock) {
      onNotify('تجاوزت الكمية المتوفرة في المخزون', 'error');
      return;
    }

    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.id !== productId ||
            (item.variantId ?? null) !== (variantId ?? null) ||
            item.size !== size ||
            item.color !== color
          ) {
            return item;
          }
          const next = item.qty + delta;
          if (prod && next > maxStock) {
            return item;
          }
          return { ...item, qty: next };
        })
        .filter((i) => i.qty > 0)
    );
  };

  // Automatic real-time cart totals
  const subtotal = Number(cart.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));

  const safeDiscountValue =
    discountType === 'percent'
      ? Math.min(100, Math.max(0, Number(discountValue) || 0))
      : Math.min(subtotal, Math.max(0, Number(discountValue) || 0));

  const manualDiscountAmount = Number(
    (discountType === 'percent'
      ? (subtotal * safeDiscountValue) / 100
      : safeDiscountValue
    ).toFixed(2)
  );

  const couponEligible = appliedCoupon && subtotal >= appliedCoupon.minOrderAmount;
  const couponDiscountAmount = couponEligible
    ? Number(
        Math.min(
          subtotal,
          appliedCoupon.type === 'percent'
            ? (subtotal * appliedCoupon.value) / 100
            : appliedCoupon.value
        ).toFixed(2)
      )
    : 0;

  const remainingBeforeLoyalty = Number(
    Math.max(0, subtotal - manualDiscountAmount - couponDiscountAmount).toFixed(2)
  );

  const pointValue = settings.loyaltyPointValue > 0 ? settings.loyaltyPointValue : 0.1;
  const effectiveRedeemPoints =
    matchedLoyaltyCustomer && redeemPoints >= settings.loyaltyMinRedeem
      ? Math.min(
          redeemPoints,
          matchedLoyaltyCustomer.points,
          Math.floor(remainingBeforeLoyalty / pointValue)
        )
      : 0;
  const loyaltyDiscountAmount = Number(
    Math.min(remainingBeforeLoyalty, effectiveRedeemPoints * pointValue).toFixed(2)
  );

  const totalDiscount = Number(
    Math.min(subtotal, manualDiscountAmount + couponDiscountAmount + loyaltyDiscountAmount).toFixed(2)
  );
  const total = Number(Math.max(0, subtotal - totalDiscount).toFixed(2));

  const expectedPointsEarned =
    customerPhone.replace(/\s+/g, '').trim().length >= 6
      ? Math.floor(total * Math.max(0, settings.loyaltyPointsPerCurrency))
      : 0;

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) return;
    if (subtotal <= 0) {
      onNotify('أضف منتجات إلى السلة أولاً قبل تطبيق الكوبون', 'error');
      return;
    }
    setValidatingCoupon(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        coupon: AppliedCouponState;
        discountAmount: number;
        message: string;
      }>('/api/store/coupons/validate', {
        method: 'POST',
        body: { code: clean, subtotal },
      });
      setAppliedCoupon(res.coupon);
      setCouponInput('');
      onNotify(res.message, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر التحقق من الكوبون', 'error');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      onNotify('السلة فارغة! امسح باركود أو اختر منتجاً أولاً.', 'error');
      return;
    }
    if (allowedBranchIds.length > 0 && !selectedBranchId) {
      onNotify('لا يوجد فرع نشط مصرح به في صلاحيات حسابك لإتمام عملية البيع.', 'error');
      return;
    }
    if (allowedTerminalIds.length > 0 && !selectedTerminalId) {
      onNotify('لا توجد نقطة بيع (POS) نشطة مصرح بها في هذا الفرع.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{ invoice: Invoice }>('/api/admin/pos/checkout', {
        method: 'POST',
        token,
        body: {
          customerName: customerName.trim() || matchedLoyaltyCustomer?.fullName || '',
          customerPhone: customerPhone.trim(),
          paymentMethod,
          discountType,
          discountValue: safeDiscountValue,
          couponCode: couponEligible ? appliedCoupon?.code : undefined,
          redeemPoints: effectiveRedeemPoints,
          branchId: selectedBranchId || undefined,
          posTerminalId: selectedTerminalId || undefined,
          items: cart.map((i) => ({ productId: i.id, variantId: i.variantId, qty: i.qty })),
        },
      });
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountValue(0);
      setDiscountType('fixed');
      setAppliedCoupon(null);
      setCouponInput('');
      setRedeemPoints(0);
      setLastScanned(null);
      onCheckoutSuccess(res.invoice);
      onNotify(
        res.invoice.loyaltyPointsEarned
          ? `تم إصدار الفاتورة ${res.invoice.invoiceNumber} ومنح ${res.invoice.loyaltyPointsEarned} نقطة ولاء`
          : `تم إصدار الفاتورة ${res.invoice.invoiceNumber} وترحيلها للمحاسبة`,
        'success'
      );
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إتمام عملية البيع', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col xl:flex-row gap-6 h-full">
      {/* Left/Main Catalog + Barcode Scanner */}
      <div className="flex-1 flex flex-col min-w-0 space-y-4">
        {/* Branch & POS Terminal Bar */}
        {(branches.length > 0 || permittedTerminals.length > 0) && (
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-rose-700 shrink-0" />
                <label className="text-xs font-bold text-slate-700 whitespace-nowrap">الفرع:</label>
                <select
                  value={selectedBranchId || ''}
                  disabled={isBranchLocked || permittedBranches.length === 0}
                  onChange={(e) => handleBranchSwitch(Number(e.target.value))}
                  aria-label="اختيار الفرع"
                  className="px-3 py-1.5 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {permittedBranches.length === 0 ? (
                    <option value="">لا توجد فروع مصرح بها</option>
                  ) : (
                    permittedBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                  نقطة البيع (POS):
                </label>
                <select
                  value={selectedTerminalId || ''}
                  disabled={branchTerminals.length === 0 || isTerminalLocked}
                  onChange={(e) => setSelectedTerminalId(Number(e.target.value))}
                  aria-label="اختيار نقطة البيع"
                  className="px-3 py-1.5 bg-slate-50 disabled:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {branchTerminals.length === 0 ? (
                    <option value="">
                      {allowedTerminalIds.length > 0
                        ? 'لا توجد أجهزة مصرح بها في هذا الفرع'
                        : 'لا توجد أجهزة نشطة'}
                    </option>
                  ) : (
                    branchTerminals.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.code})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {selectedBranch && (
              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                <span>
                  الفرع النشط: <strong className="text-slate-900">{selectedBranch.name}</strong>
                </span>
                {selectedTerminal && (
                  <span className="font-mono text-rose-700 font-bold">
                    · {selectedTerminal.code}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Dedicated Barcode Scanner Interface */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBarcodeLookup(barcodeInput);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-rose-700 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="امسح الباركود أو أدخل الرمز (مثال: 6281001001015 أو MD-101) ثم اضغط Enter..."
                className="w-full pr-10 pl-3 py-2.5 bg-slate-50 border border-slate-300 focus:bg-white focus:border-rose-700 rounded-lg text-xs font-mono focus:outline-none"
                autoComplete="off"
              />
            </div>

            <button
              type="submit"
              disabled={scanningLookup}
              className="px-4 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {scanningLookup ? 'جارٍ البحث...' : 'إضافة بالباركود'}
            </button>

            <button
              type="button"
              onClick={() => setCameraModalOpen(true)}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              مسح بالكاميرا
            </button>

            <button
              type="button"
              onClick={() => setDailyReportOpen(true)}
              className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:border-rose-700 hover:text-rose-700 text-slate-800 text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-rose-700" />
              التقرير اليومي (POS)
            </button>
          </form>

          {lastScanned && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                  <ProductImage
                    src={lastScanned.product.imageUrl}
                    alt={lastScanned.product.name}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">
                    آخر مسح: {lastScanned.product.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {lastScanned.variant?.sku || lastScanned.product.barcode} ·{' '}
                    {lastScanned.variant?.size || lastScanned.product.size} ·{' '}
                    {lastScanned.variant?.color || lastScanned.product.color}
                  </p>
                </div>
              </div>
              <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                +
                {(lastScanned.variant
                  ? getVariantEffectivePrice(lastScanned.variant, lastScanned.product)
                  : getEffectivePrice(lastScanned.product)
                ).toFixed(2)}{' '}
                {settings.currency}
              </span>
            </div>
          )}
        </div>

        {/* Search & Categories */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في أصناف نقطة البيع..."
              className="w-full pr-9 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-full sm:w-auto">
            {['الكل', 'نسائي', 'رجالي', 'أطفال', 'أحذية', 'إكسسوارات'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* POS Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3.5 pb-4">
          {filteredProducts.map((p) => {
            const branchStock = getBranchProductStock(p, selectedBranchId);
            const outOfStock = branchStock <= 0;
            const variants = p.variants || [];
            const priceRange = getProductPriceRange(p);
            const hasOffer =
              (p.badge === 'عرض' && p.discountPercent > 0) ||
              variants.some((v) => v.discountPercent > 0);
            return (
              <button
                key={p.id}
                type="button"
                disabled={outOfStock}
                onClick={() => addProductToCart(p)}
                className={`text-right bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between transition group ${
                  outOfStock
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:border-rose-700 hover:shadow-sm cursor-pointer active:scale-[0.99]'
                }`}
              >
                <div className="w-full">
                  <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                    <ProductImage
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                    {variants.length > 1 && !outOfStock && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-bold">
                        {variants.length} خيارات
                      </span>
                    )}
                    {outOfStock && (
                      <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white text-xs font-bold">
                        نفد
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono">{p.code}</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          branchStock <= settings.lowStockThreshold
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        المتوفر: {branchStock}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-xs line-clamp-1">{p.name}</h4>
                    <p className="text-[11px] text-slate-500 truncate">
                      {variants.length > 1
                        ? `${Array.from(new Set(variants.map((v) => v.size))).slice(0, 4).join(' · ')} (${Array.from(new Set(variants.map((v) => v.color))).slice(0, 2).join('، ')})`
                        : `${p.size} · ${p.color}`}
                    </p>
                  </div>
                </div>

                <div className="px-3 pb-3 pt-2 border-t border-slate-100 flex items-center justify-between w-full">
                  <div className="flex flex-col items-start leading-tight min-w-0">
                    <span className="font-mono tabular-nums font-bold text-sm text-rose-700 whitespace-nowrap">
                      {priceRange.hasMultiplePrices
                        ? `${priceRange.minPrice.toFixed(0)}-${priceRange.maxPrice.toFixed(0)} ${settings.currency}`
                        : `${priceRange.minPrice.toFixed(2)} ${settings.currency}`}
                    </span>
                    {hasOffer && !priceRange.hasMultiplePrices && (
                      <span className="font-mono text-[10px] text-slate-400 line-through whitespace-nowrap mt-0.5">
                        {p.price.toFixed(2)} {settings.currency}
                      </span>
                    )}
                  </div>
                  <span className="w-6 h-6 rounded-md bg-slate-100 group-hover:bg-rose-700 group-hover:text-white text-slate-700 flex items-center justify-center transition">
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* POS Cart / Active Invoice Panel */}
      <aside className="w-full xl:w-[410px] bg-white rounded-xl border border-slate-200 flex flex-col shrink-0 overflow-hidden h-fit xl:sticky xl:top-6">
        <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-rose-400" />
            <h3 className="font-bold text-sm">سلة فاتورة البيع</h3>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setDiscountValue(0);
                setAppliedCoupon(null);
                setRedeemPoints(0);
              }}
              className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              إفراغ
            </button>
          )}
        </div>

        {/* Customer & Loyalty Lookup */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="اسم العميل (اختياري)"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
            />
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                list="pos-loyalty-phones"
                value={customerPhone}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerPhone(val);
                  const found = loyaltyCustomers.find(
                    (c) => c.phone === val.replace(/\s+/g, '').trim()
                  );
                  if (found && !customerName) {
                    setCustomerName(found.fullName);
                  }
                }}
                placeholder="هاتف لنقاط الولاء"
                className="w-full pr-8 pl-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-slate-900"
              />
              <datalist id="pos-loyalty-phones">
                {loyaltyCustomers.map((c) => (
                  <option key={c.id} value={c.phone}>
                    {c.fullName} ({c.points} نقطة)
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          {matchedLoyaltyCustomer ? (
            <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-950 flex items-center gap-1.5 truncate">
                  <Award className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  {matchedLoyaltyCustomer.fullName} ({matchedLoyaltyCustomer.tier})
                </span>
                <span className="font-mono tabular-nums font-extrabold text-amber-800 shrink-0">
                  {matchedLoyaltyCustomer.points} نقطة
                </span>
              </div>
              {matchedLoyaltyCustomer.points >= settings.loyaltyMinRedeem && cart.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/70">
                  <span className="text-[11px] text-amber-900">استبدال نقاط:</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={matchedLoyaltyCustomer.points}
                      step={5}
                      value={redeemPoints}
                      onChange={(e) => setRedeemPoints(Math.max(0, Number(e.target.value) || 0))}
                      className="w-20 px-2 py-1 text-left font-mono tabular-nums bg-white border border-amber-300 rounded-md text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRedeemPoints(
                          redeemPoints > 0 ? 0 : matchedLoyaltyCustomer.points
                        )
                      }
                      className="px-2 py-1 rounded-md bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      {redeemPoints > 0 ? 'إلغاء' : 'استبدال الكل'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            customerPhone.replace(/\s+/g, '').trim().length >= 6 && (
              <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                سيتم تسجيل العميل تلقائياً ومنحه +{expectedPointsEarned} نقطة ولاء
              </p>
            )
          )}
        </div>

        {/* Cart Items */}
        <div className="p-3 space-y-2.5 max-h-[260px] overflow-y-auto min-h-[140px]">
          {cart.length === 0 ? (
            <div className="py-10 text-center text-slate-400 space-y-1.5">
              <ShoppingBag className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-xs font-semibold text-slate-600">السلة فارغة</p>
              <p className="text-[11px]">امسح باركود المنتج أو اضغط على أي صنف لإضافته.</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.id}-${item.variantId ?? `${item.size}-${item.color}`}`}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-50 border border-slate-200/80"
              >
                <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-white">
                  <ProductImage src={item.imageUrl} alt={item.name} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                    {item.colorHex && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-slate-300 inline-block shrink-0"
                        style={{ backgroundColor: item.colorHex }}
                      />
                    )}
                    <span className="truncate">
                      {item.size} · {item.color}
                    </span>
                  </p>
                  <p className="font-mono tabular-nums text-xs font-bold text-rose-700">
                    {(item.price * item.qty).toFixed(2)} {settings.currency}
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, item.variantId, item.size, item.color, -1)}
                    className="w-6 h-6 rounded hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center font-mono tabular-nums text-xs font-bold">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, item.variantId, item.size, item.color, 1)}
                    className="w-6 h-6 rounded hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart-Level Discount (% or Fixed) + Coupon + Totals */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          {/* Cart-level discount selector (% or Fixed value) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">خصم على السلة</span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setDiscountType('fixed');
                    setDiscountValue(0);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    discountType === 'fixed'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  قيمة ({settings.currency})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDiscountType('percent');
                    setDiscountValue(0);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition inline-flex items-center gap-0.5 cursor-pointer ${
                    discountType === 'percent'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Percent className="w-3 h-3" />
                  نسبة
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="number"
                  min={0}
                  max={discountType === 'percent' ? 100 : subtotal || 99999}
                  step={discountType === 'percent' ? '1' : '0.5'}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={discountType === 'percent' ? 'نسبة الخصم %' : 'مبلغ الخصم'}
                  className="w-full px-3 py-1.5 text-left font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-xs font-bold focus:outline-none focus:border-slate-900"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none">
                  {discountType === 'percent' ? '%' : settings.currency}
                </span>
              </div>
              {discountType === 'percent' && (
                <div className="flex items-center gap-1 shrink-0">
                  {[5, 10, 15].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDiscountValue(pct)}
                      className={`px-2 py-1.5 rounded-md border text-[11px] font-mono font-bold cursor-pointer ${
                        discountValue === pct
                          ? 'border-rose-700 bg-rose-50 text-rose-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Coupon Code Input */}
          <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5" />
                  كوبون <span className="font-mono">{appliedCoupon.code}</span>
                  {!couponEligible && (
                    <span className="text-amber-700 font-normal">
                      (الحد الأدنى {appliedCoupon.minOrderAmount})
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setAppliedCoupon(null)}
                  className="text-slate-500 hover:text-rose-700 cursor-pointer"
                  aria-label="إزالة الكوبون"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Ticket className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyCoupon();
                      }
                    }}
                    placeholder="كود كوبون الخصم (مثال: MODANA10)"
                    className="w-full pr-8 pl-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                  />
                </div>
                <button
                  type="button"
                  disabled={validatingCoupon || !couponInput.trim()}
                  onClick={handleApplyCoupon}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  {validatingCoupon ? '...' : 'تطبيق'}
                </button>
              </div>
            )}
          </div>

          {/* Automatic Breakdown */}
          <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>المجموع الفرعي</span>
              <span className="font-mono tabular-nums font-bold">
                {subtotal.toFixed(2)} {settings.currency}
              </span>
            </div>

            {manualDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-rose-700">
                <span>
                  خصم السلة{' '}
                  {discountType === 'percent' ? `(${safeDiscountValue}%)` : '(قيمة ثابتة)'}
                </span>
                <span className="font-mono tabular-nums font-bold">
                  -{manualDiscountAmount.toFixed(2)} {settings.currency}
                </span>
              </div>
            )}

            {couponDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>خصم الكوبون ({appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums font-bold">
                  -{couponDiscountAmount.toFixed(2)} {settings.currency}
                </span>
              </div>
            )}

            {loyaltyDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-amber-700">
                <span>استبدال {effectiveRedeemPoints} نقطة ولاء</span>
                <span className="font-mono tabular-nums font-bold">
                  -{loyaltyDiscountAmount.toFixed(2)} {settings.currency}
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-sm font-bold text-slate-900">الإجمالي النهائي</span>
                {expectedPointsEarned > 0 && cart.length > 0 && (
                  <p className="text-[10px] font-semibold text-amber-700">
                    سيكسب العميل +{expectedPointsEarned} نقطة ولاء
                  </p>
                )}
              </div>
              <span className="font-mono tabular-nums text-xl font-extrabold text-rose-700">
                {total.toFixed(2)} {settings.currency}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-slate-600">طريقة الدفع</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('نقدي (كاش)')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  paymentMethod === 'نقدي (كاش)'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                نقدي (كاش)
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('بطاقة بنكية')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  paymentMethod === 'بطاقة بنكية'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                بطاقة
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('تحويل بنكي')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  paymentMethod === 'تحويل بنكي'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                تحويل بنكي
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('محفظة إلكترونية')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  paymentMethod === 'محفظة إلكترونية'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                محفظة إلكترونية
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || cart.length === 0}
            onClick={handleCheckout}
            className="w-full py-3 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:bg-slate-300 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'جارٍ الإصدار...' : 'إتمام البيع وإصدار الفاتورة'}</span>
          </button>
        </div>
      </aside>

      {/* Camera Barcode Scanner Modal */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Camera className="w-4 h-4 text-rose-700" />
                ماسح الباركود بالكاميرا
              </h3>
              <button
                type="button"
                onClick={() => setCameraModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="aspect-video rounded-xl overflow-hidden bg-slate-950 relative border border-slate-800">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/80 pointer-events-none" />
              </div>
              <p className="text-xs text-slate-600 text-center">{cameraStatus}</p>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold text-slate-500">
                  مسح سريع لاختبار إضافة منتج بالباركود:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {products.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setCameraModalOpen(false);
                        handleBarcodeLookup(p.barcode);
                      }}
                      className="p-2 rounded-lg border border-slate-200 hover:border-rose-700 text-right transition cursor-pointer"
                    >
                      <p className="text-[11px] font-bold text-slate-900 truncate">{p.name}</p>
                      <p className="text-[10px] font-mono text-slate-500">{p.barcode}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* POS Variant Picker Modal */}
      {variantPickerProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm truncate">
                  اختر المقاس واللون — {variantPickerProduct.name}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  {variantPickerProduct.code} · {variantPickerProduct.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(variantPickerProduct.variants || []).map((v, idx) => {
                const eff = getVariantEffectivePrice(v, variantPickerProduct);
                const disc =
                  v.discountPercent > 0
                    ? v.discountPercent
                    : variantPickerProduct.badge === 'عرض'
                      ? variantPickerProduct.discountPercent
                      : 0;
                const vBranchStock = getBranchVariantStock(
                  variantPickerProduct,
                  v,
                  selectedBranchId
                );
                const disabled = vBranchStock <= 0;
                return (
                  <button
                    key={v.id ?? `${v.size}-${v.color}-${idx}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const prod = variantPickerProduct;
                      setVariantPickerProduct(null);
                      addProductToCart(prod, v);
                    }}
                    className={`p-3 rounded-xl border text-right flex items-center justify-between gap-2 transition ${
                      disabled
                        ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed'
                        : 'bg-white border-slate-200 hover:border-rose-700 hover:bg-rose-50/40 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: v.colorHex || '#78716c' }}
                        />
                        <span className="font-mono font-extrabold text-xs text-slate-900">
                          {v.size}
                        </span>
                        <span className="text-xs text-slate-600 truncate">· {v.color}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {vBranchStock > 0 ? `المتوفر بالفرع: ${vBranchStock}` : 'نفدت الكمية'}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className="font-mono tabular-nums font-extrabold text-xs text-rose-700">
                        {eff.toFixed(2)} {settings.currency}
                      </p>
                      {disc > 0 && (
                        <p className="text-[10px] font-bold text-emerald-700">خصم {disc}%</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Daily POS Sales Report Modal */}
      {dailyReportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-50 rounded-2xl max-w-6xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-rose-700" />
                <h3 className="font-extrabold text-slate-900 text-sm">
                  تقرير المبيعات اليومي لنقطة المبيعات (POS)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDailyReportOpen(false)}
                aria-label="إغلاق التقرير"
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <DailySalesReportPanel
                settings={settings}
                branches={branches}
                posTerminals={posTerminals}
                currentUser={currentUser}
                initialBranchId={selectedBranchId || null}
                initialTerminalId={selectedTerminalId || null}
                getToken={getToken}
                onSelectInvoice={(inv) => {
                  setDailyReportOpen(false);
                  onSelectInvoice?.(inv);
                }}
                onNotify={onNotify}
                defaultSourceFilter="pos"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
