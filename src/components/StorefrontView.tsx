import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Heart,
  MessageSquare,
  Minus,
  Navigation,
  PackageSearch,
  Plus,
  RefreshCw,
  Ruler,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  BRAND_LOGO,
  CATEGORY_SUBTYPES,
  CustomerProfileData,
  DEFAULT_STORE_CATEGORIES,
  DEFAULT_STORE_NAVBAR_ITEMS,
  DeliveryZone,
  HERO_IMAGE,
  LineItem,
  OnlineOrder,
  Product,
  ProductColorOption,
  ProductReview,
  ProductVariant,
  STORE_SECTION_ROUTES,
  SeoSettings,
  SizeGroup,
  StoreAd,
  StoreCategoryConfig,
  StoreNavbarItem,
  StoreSettings,
  getEffectivePrice,
  getProductPriceRange,
  getResolvedSectionRoutes,
  getVariantEffectivePrice,
} from '../types';
import { ProductImage } from './ProductImage';
import { ProductCompareModal } from './ProductCompareModal';
import { SupportChatWidget } from './SupportChatWidget';
import { AccountTab, CustomerAccountModal } from './CustomerAccountModal';
import { apiRequest } from '../lib/api';
import { useSeoMeta } from '../lib/useSeoMeta';

interface StorefrontViewProps {
  products: Product[];
  sizeGroups?: SizeGroup[];
  productColors?: ProductColorOption[];
  storeAds?: StoreAd[];
  deliveryZones: DeliveryZone[];
  settings: StoreSettings;
  seo: SeoSettings | null;
  loading: boolean;
  customerToken: string | null;
  customerProfile: CustomerProfileData | null;
  onCustomerAuthSuccess: (token: string, profile: CustomerProfileData) => void;
  onCustomerProfileUpdate: (profile: CustomerProfileData) => void;
  onCustomerRefresh: () => void;
  onCustomerLogout: () => void;
  onOrderCreated: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type MainSection = string;

export function StorefrontView({
  products,
  sizeGroups = [],
  productColors = [],
  storeAds = [],
  deliveryZones,
  settings,
  seo,
  loading,
  customerToken,
  customerProfile,
  onCustomerAuthSuccess,
  onCustomerProfileUpdate,
  onCustomerRefresh,
  onCustomerLogout,
  onOrderCreated,
  onNotify,
}: StorefrontViewProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { slug, code: routeProductCode } = useParams<{ slug?: string; code?: string }>();

  const storeCategories: StoreCategoryConfig[] = useMemo(() => {
    const raw =
      settings.storeCategories && settings.storeCategories.length > 0
        ? settings.storeCategories
        : DEFAULT_STORE_CATEGORIES;
    return [...raw].filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [settings.storeCategories]);

  const navbarItems: StoreNavbarItem[] = useMemo(() => {
    const raw =
      settings.navbarItems && settings.navbarItems.length > 0
        ? settings.navbarItems
        : DEFAULT_STORE_NAVBAR_ITEMS;
    return [...raw].filter((n) => n.visible).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [settings.navbarItems]);

  const resolvedRoutes = useMemo(() => getResolvedSectionRoutes(settings), [settings]);

  const resolvePathForSection = useCallback(
    (sec: MainSection, sub = 'الكل'): string => {
      if (sec === 'الكل' && sub === 'الكل') return '/';
      if (sub !== 'الكل') {
        const navMatch = navbarItems.find((n) => n.subCategory === sub);
        if (navMatch) return navMatch.path;
        const catMatch = storeCategories.find((c) => c.name === sub);
        if (catMatch) return `/section/${catMatch.slug}`;
        const routeMatch = resolvedRoutes.find((r) => r.subCategory === sub);
        if (routeMatch) return routeMatch.path;
      }
      const mainNavMatch = navbarItems.find(
        (n) => n.mainSection === sec && n.subCategory === 'الكل'
      );
      if (mainNavMatch) return mainNavMatch.path;
      const mainRouteMatch = resolvedRoutes.find(
        (r) => r.mainSection === sec && r.subCategory === 'الكل'
      );
      if (mainRouteMatch) return mainRouteMatch.path;
      if (sub === 'نسائي') return '/section/women';
      if (sub === 'رجالي') return '/section/men';
      if (sub === 'أطفال') return '/section/kids';
      if (sub === 'أحذية' || sec === 'أحذية') return '/section/shoes';
      if (sub === 'إكسسوارات' || sec === 'إكسسوارات') return '/section/accessories';
      if (sec === 'ملابس') return '/section/clothing';
      if (sec === 'تخفيضات') return '/section/offers';
      return '/';
    },
    [navbarItems, storeCategories, resolvedRoutes]
  );

  const activeRouteDef = useMemo(() => {
    if (!slug) return resolvedRoutes[0] || STORE_SECTION_ROUTES[0];
    return (
      resolvedRoutes.find((r) => r.slug === slug) ||
      resolvedRoutes[0] ||
      STORE_SECTION_ROUTES[0]
    );
  }, [slug, resolvedRoutes]);

  const [mainSection, setMainSection] = useState<MainSection>(activeRouteDef.mainSection);
  const [subCategory, setSubCategory] = useState<string>(activeRouteDef.subCategory);
  const [subType, setSubType] = useState<string>('الكل');
  const [sizeFilter, setSizeFilter] = useState<string>('الكل');
  const [colorFilter, setColorFilter] = useState<string>('الكل');
  const [sortBy, setSortBy] = useState<string>('default');
  const [search, setSearch] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const lastTrackedSearchRef = useRef<string>('');
  const lastTrackedProductIdRef = useRef<number | null>(null);

  const [selectedVariantKeyByProduct, setSelectedVariantKeyByProduct] = useState<
    Record<number, string>
  >({});

  const [cart, setCart] = useState<LineItem[]>([]);
  const [wishlist, setWishlist] = useState<number[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>(() => {
    try {
      const raw = window.localStorage.getItem('modana_compare_ids');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is number => typeof id === 'number').slice(0, 4)
        : [];
    } catch {
      return [];
    }
  });
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalTab, setAccountModalTab] = useState<AccountTab>('overview');
  const [trackOrderNumber, setTrackOrderNumber] = useState<string>('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeGuideTab, setSizeGuideTab] = useState<'clothing' | 'pants' | 'shoes'>('clothing');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [detailsModalProduct, setDetailsModalProduct] = useState<Product | null>(null);
  const [qvDetailsOpen, setQvDetailsOpen] = useState(false);
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [productRatingStats, setProductRatingStats] = useState<{
    avgRating: number;
    ratingCount: number;
  }>({ avgRating: 0, ratingCount: 0 });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewsDrawerOpen, setReviewsDrawerOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OnlineOrder | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState<number>(0);

  // Storefront Coupon State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    type: string;
    value: number;
    minOrderAmount: number;
  } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  // Storefront Loyalty Lookup & Redeem State
  const [loyaltyLookup, setLoyaltyLookup] = useState<{
    found: boolean;
    fullName?: string;
    points: number;
    tier: string;
    pointValue: number;
    minRedeem: number;
  } | null>(null);
  const [checkingLoyalty, setCheckingLoyalty] = useState(false);
  const [redeemPoints, setRedeemPoints] = useState<number>(0);

  const [submittingOrder, setSubmittingOrder] = useState(false);

  useEffect(() => {
    if (deliveryZones.length > 0 && !deliveryZones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(deliveryZones[0].id);
    }
  }, [deliveryZones, selectedZoneId]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
        setHighlightedIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const autocompleteSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return products.slice(0, 5);
    }
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.color.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.subType.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, search]);

  const keywordSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = new Set<string>();
    products.forEach((p) => {
      if (p.subType) pool.add(p.subType);
      if (p.color) pool.add(p.color);
    });
    const all = Array.from(pool);
    if (!q) return all.slice(0, 5);
    return all.filter((term) => term.toLowerCase().includes(q) && term.toLowerCase() !== q).slice(0, 4);
  }, [products, search]);

  // Sync section filters when URL route changes
  useEffect(() => {
    setMainSection(activeRouteDef.mainSection);
    setSubCategory(activeRouteDef.subCategory);
    setSubType('الكل');
  }, [activeRouteDef]);

  // Sync wishlist, shipping info & loyalty balance when customer logs in or updates profile
  useEffect(() => {
    if (customerProfile) {
      setWishlist(customerProfile.wishlistIds || []);
      if (customerProfile.customer.fullName && !customerName) {
        setCustomerName(customerProfile.customer.fullName);
      }
      if (customerProfile.customer.phone && !customerPhone) {
        setCustomerPhone(customerProfile.customer.phone);
      }
      if (customerProfile.customer.shippingAddress && !customerAddress) {
        setCustomerAddress(customerProfile.customer.shippingAddress);
      }
      if (
        customerProfile.customer.shippingZoneId &&
        deliveryZones.some((z) => z.id === customerProfile.customer.shippingZoneId)
      ) {
        setSelectedZoneId(customerProfile.customer.shippingZoneId);
      }
      if (customerProfile.loyalty.points > 0) {
        setLoyaltyLookup({
          found: true,
          fullName: customerProfile.customer.fullName,
          points: customerProfile.loyalty.points,
          tier: customerProfile.loyalty.tier,
          pointValue: settings.loyaltyPointValue,
          minRedeem: settings.loyaltyMinRedeem,
        });
      }
    }
  }, [customerProfile, deliveryZones, settings.loyaltyPointValue, settings.loyaltyMinRedeem]);

  // Track active storefront visit duration for signed-in customers every 20 seconds
  const currentPathRef = useRef(location.pathname);
  useEffect(() => {
    currentPathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    if (!customerToken) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      apiRequest<{ ok: boolean; totalVisitSeconds?: number }>('/api/customer/visit-heartbeat', {
        method: 'POST',
        token: customerToken,
        body: { seconds: 20, sectionPath: currentPathRef.current },
      })
        .then((res) => {
          if (res.ok && typeof res.totalVisitSeconds === 'number') {
            onCustomerRefresh();
          }
        })
        .catch(() => {});
    }, 20000);
    return () => window.clearInterval(intervalId);
  }, [customerToken, onCustomerRefresh]);

  const trackAnalyticsEvent = useCallback(
    (payload: { eventType: 'view' | 'search'; productId?: number; searchQuery?: string; category?: string }) => {
      apiRequest('/api/store/analytics/track', {
        method: 'POST',
        token: customerToken || undefined,
        body: payload,
      }).catch(() => {});
    },
    [customerToken]
  );

  // Sync /product/:code route with Quick View modal + track product view
  useEffect(() => {
    if (!routeProductCode || products.length === 0) return;
    const found = products.find(
      (p) => p.code.toLowerCase() === decodeURIComponent(routeProductCode).toLowerCase()
    );
    if (found) {
      setQuickViewProduct(found);
      if (lastTrackedProductIdRef.current !== found.id) {
        lastTrackedProductIdRef.current = found.id;
        trackAnalyticsEvent({
          eventType: 'view',
          productId: found.id,
          category: found.category,
        });
      }
    }
  }, [routeProductCode, products, trackAnalyticsEvent]);

  // Debounced search query analytics tracking
  useEffect(() => {
    const clean = search.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      const normalized = clean.toLowerCase();
      if (lastTrackedSearchRef.current !== normalized) {
        lastTrackedSearchRef.current = normalized;
        trackAnalyticsEvent({
          eventType: 'search',
          searchQuery: clean,
        });
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [search, trackAnalyticsEvent]);

  const openProductQuickView = (product: Product) => {
    setQuickViewProduct(product);
    if (lastTrackedProductIdRef.current !== product.id) {
      lastTrackedProductIdRef.current = product.id;
      trackAnalyticsEvent({
        eventType: 'view',
        productId: product.id,
        category: product.category,
      });
    }
    navigate(`/product/${encodeURIComponent(product.code)}`);
  };

  const closeProductQuickView = () => {
    setQuickViewProduct(null);
    if (routeProductCode) {
      navigate(activeRouteDef.path, { replace: true });
    }
  };

  useEffect(() => {
    setReviewsDrawerOpen(false);
    setQvDetailsOpen(false);
    if (!quickViewProduct) {
      setProductReviews([]);
      return;
    }
    let cancelled = false;
    setLoadingReviews(true);
    setProductRatingStats({
      avgRating: quickViewProduct.avgRating ?? 0,
      ratingCount: quickViewProduct.ratingCount ?? 0,
    });
    apiRequest<{ avgRating: number; ratingCount: number; reviews: ProductReview[] }>(
      `/api/store/products/${quickViewProduct.id}/reviews`
    )
      .then((res) => {
        if (cancelled) return;
        setProductReviews(res.reviews || []);
        setProductRatingStats({ avgRating: res.avgRating, ratingCount: res.ratingCount });
        if (customerProfile) {
          const own = (res.reviews || []).find(
            (r) => r.customerId === customerProfile.customer.id
          );
          if (own) {
            setReviewRating(own.rating);
            setReviewComment(own.comment);
          } else {
            setReviewRating(5);
            setReviewComment('');
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [quickViewProduct?.id, customerProfile?.customer.id]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickViewProduct || !customerToken) return;
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{
        avgRating: number;
        ratingCount: number;
        reviews: ProductReview[];
        profile?: CustomerProfileData;
      }>(`/api/customer/products/${quickViewProduct.id}/reviews`, {
        method: 'POST',
        token: customerToken,
        body: {
          rating: reviewRating,
          comment: reviewComment.trim(),
        },
      });
      setProductReviews(res.reviews || []);
      setProductRatingStats({ avgRating: res.avgRating, ratingCount: res.ratingCount });
      if (res.profile) onCustomerProfileUpdate(res.profile);
      onOrderCreated();
      onNotify('شكراً لك! تم نشر تقييمك على المنتج بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ التقييم', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const activeSectionSeo = useMemo(() => {
    const custom = seo?.sectionMeta?.[activeRouteDef.slug];
    return {
      title: custom?.title || activeRouteDef.defaultTitle,
      description: custom?.description || activeRouteDef.defaultDescription,
      keywords: custom?.keywords || activeRouteDef.defaultKeywords,
      h1: custom?.h1 || activeRouteDef.defaultH1,
      kicker: custom?.kicker || '',
      subtitle: custom?.subtitle || '',
      ogImage: custom?.ogImage || '',
      robots: custom?.robots || '',
      ctaText: custom?.ctaText || '',
      ctaTarget: custom?.ctaTarget || '',
    };
  }, [seo, activeRouteDef]);

  // Dynamic SEO Head Tags + Schema.org JSON-LD per Route / Product
  const seoMetaConfig = useMemo(() => {
    if (quickViewProduct) {
      const effPrice = getEffectivePrice(quickViewProduct);
      return {
        title: `${quickViewProduct.name} | ${settings.storeName}`,
        description: `تسوق ${quickViewProduct.name} (${quickViewProduct.category} - ${quickViewProduct.subType}) بمقاس ${quickViewProduct.size} ولون ${quickViewProduct.color} بسعر ${effPrice.toFixed(2)}${settings.currency} من متجر ${settings.storeName}.`,
        keywords: `${quickViewProduct.name}, ${quickViewProduct.category}, ${quickViewProduct.subType}, ${quickViewProduct.color}, ${settings.storeName}`,
        ogImage: quickViewProduct.imageUrl || seo?.ogImage || HERO_IMAGE,
        robots: seo?.robotsDirective || 'index, follow',
        googleVerification: seo?.googleVerification || '',
        canonicalPath: `/product/${encodeURIComponent(quickViewProduct.code)}`,
        ogType: 'product' as const,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: quickViewProduct.name,
          sku: quickViewProduct.code,
          category: quickViewProduct.category,
          color: quickViewProduct.color,
          size: quickViewProduct.size,
          image: quickViewProduct.imageUrl,
          offers: {
            '@type': 'Offer',
            price: effPrice,
            priceCurrency: 'USD',
            availability:
              quickViewProduct.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
          },
        },
      };
    }

    return {
      title:
        activeRouteDef.slug === 'home' && seo?.siteTitle
          ? seo.siteTitle
          : activeSectionSeo.title,
      description:
        activeRouteDef.slug === 'home' && seo?.metaDescription
          ? seo.metaDescription
          : activeSectionSeo.description,
      keywords: activeSectionSeo.keywords || seo?.metaKeywords || '',
      ogImage: activeSectionSeo.ogImage || seo?.ogImage || HERO_IMAGE,
      robots: activeSectionSeo.robots || seo?.robotsDirective || 'index, follow',
      googleVerification: seo?.googleVerification || '',
      canonicalPath: activeRouteDef.path,
      ogType: 'website' as const,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': activeRouteDef.slug === 'home' ? 'ClothingStore' : 'CollectionPage',
        name: activeSectionSeo.title,
        description: activeSectionSeo.description,
        inLanguage: 'ar',
      },
    };
  }, [quickViewProduct, settings, seo, activeRouteDef, activeSectionSeo]);

  useSeoMeta(seoMetaConfig);

  const selectMainSection = (sec: MainSection, sub = 'الكل') => {
    setMainSection(sec);
    setSubCategory(sub);
    setSubType('الكل');
    const targetPath = resolvePathForSection(sec, sub);
    navigate(targetPath);
  };

  const navigateToSectionSlug = (targetSlug: string) => {
    const route = resolvedRoutes.find((r) => r.slug === targetSlug) || resolvedRoutes[0];
    setMainSection(route.mainSection);
    setSubCategory(route.subCategory);
    setSubType('الكل');
    navigate(route.path);
  };

  const activeSubTypes = useMemo(() => {
    let target: string | null = null;
    if (mainSection === 'أحذية') target = 'أحذية';
    else if (mainSection === 'إكسسوارات') target = 'إكسسوارات';
    else if (subCategory !== 'الكل') target = subCategory;
    else if (mainSection !== 'الكل' && mainSection !== 'ملابس' && mainSection !== 'تخفيضات') {
      target = mainSection;
    }
    if (!target) return [];
    const catObj = storeCategories.find((c) => c.name === target);
    const list = catObj?.subTypes || CATEGORY_SUBTYPES[target];
    return list && list.length > 0 ? ['الكل', ...list] : [];
  }, [mainSection, subCategory, storeCategories]);

  const variantKey = (v: Pick<ProductVariant, 'size' | 'color'>) => `${v.size}::${v.color}`;

  const resolveSelectedVariant = useCallback(
    (p: Product): ProductVariant | null => {
      const variants = p.variants || [];
      if (variants.length === 0) return null;
      const savedKey = selectedVariantKeyByProduct[p.id];
      if (savedKey) {
        const matched = variants.find((v) => variantKey(v) === savedKey);
        if (matched) return matched;
      }
      return variants.find((v) => v.stock > 0) || variants[0];
    },
    [selectedVariantKeyByProduct]
  );

  const selectVariantOption = (
    p: Product,
    opts: { size?: string; color?: string }
  ) => {
    const variants = p.variants || [];
    if (variants.length === 0) return;
    const current = resolveSelectedVariant(p) || variants[0];
    const targetSize = opts.size ?? current.size;
    const targetColor = opts.color ?? current.color;
    const exact =
      variants.find((v) => v.size === targetSize && v.color === targetColor) ||
      (opts.size
        ? variants.find((v) => v.size === opts.size && v.stock > 0) ||
          variants.find((v) => v.size === opts.size)
        : variants.find((v) => v.color === opts.color && v.stock > 0) ||
          variants.find((v) => v.color === opts.color));
    if (exact) {
      setSelectedVariantKeyByProduct((prev) => ({
        ...prev,
        [p.id]: variantKey(exact),
      }));
    }
  };

  const availableSizes = useMemo(() => {
    const sizeSet = new Set<string>();
    products.forEach((p) => {
      if (p.variants && p.variants.length > 0) {
        p.variants.forEach((v) => {
          if (v.size) sizeSet.add(v.size);
        });
      } else if (p.size) {
        sizeSet.add(p.size);
      }
    });
    const clothingOrder = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', 'Free Size'];
    return Array.from(sizeSet).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      const ia = clothingOrder.indexOf(a);
      const ib = clothingOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'ar');
    });
  }, [products]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    productColors.forEach((c) => {
      map.set(c.name, c.hexCode);
    });
    products.forEach((p) => {
      if (p.variants && p.variants.length > 0) {
        p.variants.forEach((v) => {
          if (v.color && !map.has(v.color)) {
            map.set(v.color, v.colorHex || '#78716c');
          }
        });
      } else if (p.color && !map.has(p.color)) {
        map.set(p.color, '#78716c');
      }
    });
    return Array.from(map.entries()).map(([name, hexCode]) => ({ name, hexCode }));
  }, [products, productColors]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const variants = p.variants || [];
      let matchMain = true;
      if (mainSection === 'ملابس') {
        const clothingCats = storeCategories
          .filter((c) => c.parentGroup === 'ملابس')
          .map((c) => c.name);
        const targets = clothingCats.length > 0 ? clothingCats : ['نسائي', 'رجالي', 'أطفال'];
        matchMain = targets.includes(p.category);
      } else if (mainSection === 'أحذية') {
        const shoeCats = storeCategories
          .filter((c) => c.parentGroup === 'أحذية')
          .map((c) => c.name);
        const targets = shoeCats.length > 0 ? shoeCats : ['أحذية'];
        matchMain = targets.includes(p.category) || p.category === 'أحذية';
      } else if (mainSection === 'إكسسوارات') {
        const accCats = storeCategories
          .filter((c) => c.parentGroup === 'إكسسوارات')
          .map((c) => c.name);
        const targets = accCats.length > 0 ? accCats : ['إكسسوارات'];
        matchMain = targets.includes(p.category) || p.category === 'إكسسوارات';
      } else if (mainSection === 'تخفيضات') {
        matchMain =
          (p.badge === 'عرض' && p.discountPercent > 0) ||
          variants.some((v) => v.discountPercent > 0);
      } else if (mainSection !== 'الكل') {
        matchMain = p.category === mainSection;
      }

      const matchSub = subCategory === 'الكل' || p.category === subCategory;
      const matchType = subType === 'الكل' || p.subType === subType;
      const matchSize =
        sizeFilter === 'الكل' ||
        p.size === sizeFilter ||
        variants.some((v) => v.size === sizeFilter);
      const matchColor =
        colorFilter === 'الكل' ||
        p.color === colorFilter ||
        variants.some((v) => v.color === colorFilter);
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        p.subType.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        variants.some(
          (v) =>
            v.color.toLowerCase().includes(q) ||
            v.size.toLowerCase().includes(q) ||
            (v.sku || '').toLowerCase().includes(q)
        );

      return matchMain && matchSub && matchType && matchSize && matchColor && matchSearch;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort(
        (a, b) => getProductPriceRange(a).minPrice - getProductPriceRange(b).minPrice
      );
    }
    if (sortBy === 'price-desc') {
      return [...list].sort(
        (a, b) => getProductPriceRange(b).maxPrice - getProductPriceRange(a).maxPrice
      );
    }
    if (sortBy === 'discount') {
      const maxDisc = (p: Product) =>
        Math.max(
          p.discountPercent || 0,
          ...(p.variants || []).map((v) => v.discountPercent || 0)
        );
      return [...list].sort((a, b) => maxDisc(b) - maxDisc(a));
    }
    return list;
  }, [
    products,
    storeCategories,
    mainSection,
    subCategory,
    subType,
    sizeFilter,
    colorFilter,
    sortBy,
    search,
  ]);

  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const cartSubtotal = Number(cart.reduce((sum, i) => sum + i.price * i.qty, 0).toFixed(2));
  const selectedZone =
    deliveryZones.find((z) => z.id === selectedZoneId) || deliveryZones[0] || null;
  const freeDeliveryThreshold = settings.freeDeliveryThreshold || 0;
  const qualifiesFreeDelivery =
    freeDeliveryThreshold > 0 && cartSubtotal >= freeDeliveryThreshold;
  const effectiveDeliveryFee =
    cart.length === 0 ? 0 : qualifiesFreeDelivery ? 0 : selectedZone ? selectedZone.fee : 3;

  const couponEligible = appliedCoupon && cartSubtotal >= appliedCoupon.minOrderAmount;
  const couponDiscountAmount = couponEligible
    ? Number(
        Math.min(
          cartSubtotal,
          appliedCoupon.type === 'percent'
            ? (cartSubtotal * appliedCoupon.value) / 100
            : appliedCoupon.value
        ).toFixed(2)
      )
    : 0;

  const afterCoupon = Number(Math.max(0, cartSubtotal - couponDiscountAmount).toFixed(2));
  const pointValue = loyaltyLookup?.pointValue || settings.loyaltyPointValue || 0.1;
  const minRedeem = loyaltyLookup?.minRedeem || settings.loyaltyMinRedeem || 20;
  const effectiveRedeemPoints =
    loyaltyLookup?.found && redeemPoints >= minRedeem
      ? Math.min(redeemPoints, loyaltyLookup.points, Math.floor(afterCoupon / pointValue))
      : 0;
  const loyaltyDiscountAmount = Number(
    Math.min(afterCoupon, effectiveRedeemPoints * pointValue).toFixed(2)
  );

  const netMerchandise = Number(
    Math.max(0, cartSubtotal - couponDiscountAmount - loyaltyDiscountAmount).toFixed(2)
  );
  const cartTotal = Number((netMerchandise + effectiveDeliveryFee).toFixed(2));
  const expectedEarnPoints = Math.floor(
    netMerchandise * Math.max(0, settings.loyaltyPointsPerCurrency || 1)
  );

  const addToCart = (p: Product, explicitVariant?: ProductVariant) => {
    const chosenVariant = explicitVariant ?? resolveSelectedVariant(p);
    const availableStock = chosenVariant ? chosenVariant.stock : p.stock;
    if (availableStock <= 0) {
      onNotify('نفدت كمية هذا المقاس / اللون من المخزون حالياً', 'error');
      return;
    }
    const targetSize = chosenVariant ? chosenVariant.size : p.size;
    const targetColor = chosenVariant ? chosenVariant.color : p.color;
    const targetVariantId = chosenVariant?.id;
    const price = chosenVariant
      ? getVariantEffectivePrice(chosenVariant, p)
      : getEffectivePrice(p);
    const originalPrice = chosenVariant ? chosenVariant.price : p.price;

    const existingInCart = cart.find(
      (i) =>
        i.id === p.id &&
        (i.variantId ?? null) === (targetVariantId ?? null) &&
        i.size === targetSize &&
        i.color === targetColor
    );
    if (existingInCart && existingInCart.qty >= availableStock) {
      onNotify('هذه أقصى كمية متوفرة في المخزون حالياً', 'error');
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (i) =>
          i.id === p.id &&
          (i.variantId ?? null) === (targetVariantId ?? null) &&
          i.size === targetSize &&
          i.color === targetColor
      );
      if (existing) {
        if (existing.qty >= availableStock) {
          return prev;
        }
        return prev.map((i) =>
          i.id === p.id &&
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
          id: p.id,
          variantId: targetVariantId,
          code: chosenVariant?.sku || p.code,
          barcode: p.barcode,
          name: p.name,
          category: p.category,
          size: targetSize,
          color: targetColor,
          colorHex: chosenVariant?.colorHex,
          price,
          originalPrice,
          qty: 1,
          imageUrl: p.imageUrl,
        },
      ];
    });
    onNotify(`تمت إضافة "${p.name}" (${targetSize} · ${targetColor}) إلى السلة`, 'success');
  };

  const updateCartQty = (
    id: number,
    variantId: number | undefined,
    size: string,
    color: string,
    delta: number
  ) => {
    const prod = products.find((p) => p.id === id);
    const matchedVariant =
      prod?.variants?.find(
        (v) =>
          (variantId !== undefined && v.id === variantId) ||
          (v.size === size && v.color === color)
      ) || null;
    const maxStock = matchedVariant ? matchedVariant.stock : prod?.stock ?? 9999;

    const currentItem = cart.find(
      (item) =>
        item.id === id &&
        (item.variantId ?? null) === (variantId ?? null) &&
        item.size === size &&
        item.color === color
    );
    if (prod && currentItem && currentItem.qty + delta > maxStock) {
      onNotify('الكمية المطلوبة تتجاوز المخزون المتوفر', 'error');
      return;
    }

    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.id !== id ||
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

  const toggleWishlist = (id: number) => {
    if (customerToken) {
      apiRequest<{ added: boolean; wishlistIds: number[]; profile?: CustomerProfileData }>(
        '/api/customer/wishlist/toggle',
        {
          method: 'POST',
          token: customerToken,
          body: { productId: id },
        }
      )
        .then((res) => {
          setWishlist(res.wishlistIds);
          if (res.profile) onCustomerProfileUpdate(res.profile);
          onNotify(res.added ? 'تم الحفظ في مفضلة حسابك' : 'تمت الإزالة من المفضلة', 'success');
        })
        .catch(() => {
          onNotify('تعذر تحديث قائمة المفضلة', 'error');
        });
      return;
    }

    const exists = wishlist.includes(id);
    setWishlist((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    onNotify(exists ? 'تمت الإزالة من المفضلة' : 'تمت الإضافة إلى المفضلة', 'success');
  };

  useEffect(() => {
    try {
      window.localStorage.setItem('modana_compare_ids', JSON.stringify(compareIds));
    } catch {
      // ignore storage errors
    }
  }, [compareIds]);

  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [compareIds, products]
  );

  const addProductToCompare = (productId: number) => {
    if (compareIds.includes(productId)) return;
    if (compareIds.length >= 4) {
      onNotify('الحد الأقصى للمقارنة 4 منتجات في نفس الوقت — أزل منتجاً أولاً', 'error');
      return;
    }
    setCompareIds((prev) => {
      if (prev.includes(productId) || prev.length >= 4) return prev;
      return [...prev, productId];
    });
    onNotify('تمت إضافة المنتج إلى جدول المقارنة', 'success');
  };

  const removeProductFromCompare = (productId: number) => {
    setCompareIds((prev) => prev.filter((id) => id !== productId));
  };

  const toggleCompareProduct = (productId: number) => {
    if (compareIds.includes(productId)) {
      removeProductFromCompare(productId);
      onNotify('تمت إزالة المنتج من المقارنة', 'success');
    } else {
      addProductToCompare(productId);
    }
  };

  const clearCompareProducts = () => {
    setCompareIds([]);
    onNotify('تم إفراغ قائمة المقارنة', 'success');
  };

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) return;
    setCheckingCoupon(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        coupon: { code: string; type: string; value: number; minOrderAmount: number };
        discountAmount: number;
        message: string;
      }>('/api/store/coupons/validate', {
        method: 'POST',
        body: { code: clean, subtotal: cartSubtotal },
      });
      setAppliedCoupon(res.coupon);
      setCouponInput('');
      onNotify(res.message, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'رمز الكوبون غير صالح', 'error');
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleLookupLoyalty = async () => {
    const clean = customerPhone.replace(/\s+/g, '').trim();
    if (clean.length < 6) {
      onNotify('يرجى إدخال رقم الهاتف أولاً للاستعلام عن نقاطك', 'error');
      return;
    }
    setCheckingLoyalty(true);
    try {
      const res = await apiRequest<{
        found: boolean;
        customer?: {
          fullName: string;
          points: number;
          tier: string;
          minRedeem: number;
          pointValue: number;
        };
      }>('/api/store/loyalty/lookup', {
        method: 'POST',
        body: { phone: clean },
      });
      if (res.found && res.customer) {
        setLoyaltyLookup({
          found: true,
          fullName: res.customer.fullName,
          points: res.customer.points,
          tier: res.customer.tier,
          minRedeem: res.customer.minRedeem,
          pointValue: res.customer.pointValue,
        });
        if (!customerName) setCustomerName(res.customer.fullName);
        onNotify(`رصيدك الحالي ${res.customer.points} نقطة ولاء`, 'success');
      } else {
        setLoyaltyLookup({
          found: false,
          points: 0,
          tier: 'برونزي',
          minRedeem: settings.loyaltyMinRedeem,
          pointValue: settings.loyaltyPointValue,
        });
        setRedeemPoints(0);
        onNotify('لا يوجد رصيد سابق لهذا الرقم — ستبدأ بكسب النقاط مع هذا الطلب!', 'success');
      }
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر الاستعلام عن النقاط', 'error');
    } finally {
      setCheckingLoyalty(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmittingOrder(true);
    try {
      const res = await apiRequest<{ order: OnlineOrder }>('/api/store/orders', {
        method: 'POST',
        token: customerToken || undefined,
        body: {
          customerName,
          phone: customerPhone,
          address: customerAddress,
          deliveryZoneId: selectedZone?.id,
          deliveryFee: effectiveDeliveryFee,
          couponCode: couponEligible ? appliedCoupon?.code : undefined,
          redeemPoints: effectiveRedeemPoints,
          items: cart.map((i) => ({ productId: i.id, variantId: i.variantId, qty: i.qty })),
        },
      });
      setConfirmedOrder(res.order);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setAppliedCoupon(null);
      setCouponInput('');
      setLoyaltyLookup(null);
      setRedeemPoints(0);
      onOrderCreated();
      onNotify(`تم استلام طلبك بنجاح (${res.order.orderNumber})`, 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر إرسال الطلب', 'error');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const sectionTitle = useMemo(() => {
    if (mainSection === 'تخفيضات') return 'تخفيضات وعروض الموسم';
    if (mainSection === 'أحذية') return subType === 'الكل' ? 'تشكيلة الأحذية' : `الأحذية · ${subType}`;
    if (mainSection === 'إكسسوارات')
      return subType === 'الكل' ? 'الإكسسوارات والحقائب' : `الإكسسوارات · ${subType}`;
    if (subCategory !== 'الكل') {
      return subType === 'الكل' ? `تشكيلة ${subCategory}` : `${subCategory} · ${subType}`;
    }
    return mainSection === 'ملابس' ? 'تشكيلة الملابس' : 'جميع التشكيلات المختارة';
  }, [mainSection, subCategory, subType]);

  const wishlistProducts = products.filter((p) => wishlist.includes(p.id));

  const heroSliderAds = useMemo(
    () => storeAds.filter((a) => a.active && a.slot === 'hero_slider'),
    [storeAds]
  );
  const homeTopAds = useMemo(
    () => storeAds.filter((a) => a.active && a.slot === 'home_top'),
    [storeAds]
  );
  const homeBottomAds = useMemo(
    () => storeAds.filter((a) => a.active && a.slot === 'home_bottom'),
    [storeAds]
  );

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroSliderPaused, setHeroSliderPaused] = useState(false);

  useEffect(() => {
    if (heroSliderAds.length > 0 && heroSlideIdx >= heroSliderAds.length) {
      setHeroSlideIdx(0);
    }
  }, [heroSliderAds.length, heroSlideIdx]);

  useEffect(() => {
    if (heroSliderAds.length <= 1 || heroSliderPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSliderAds.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [heroSliderAds.length, heroSliderPaused]);

  const handleAdNavigate = (ad: StoreAd) => {
    if (ad.linkType === 'product' && ad.targetProductId) {
      const targetProd = products.find((p) => p.id === ad.targetProductId);
      if (targetProd) {
        openProductQuickView(targetProd);
        return;
      }
    }
    if (ad.linkType === 'section') {
      const targetRoute = resolvedRoutes.find((r) => r.slug === ad.targetSection);
      setSubType('الكل');
      navigate(targetRoute ? targetRoute.path : '/section/offers');
    }
  };

  const renderFixedAdZone = (zoneAds: StoreAd[], variant: 'top' | 'bottom') => {
    if (activeRouteDef.slug !== 'home' || zoneAds.length === 0) return null;

    if (zoneAds.length === 1) {
      const ad = zoneAds[0];
      const linkedProduct =
        ad.linkType === 'product' && ad.targetProductId
          ? products.find((p) => p.id === ad.targetProductId)
          : null;
      const isDarkSurface = variant === 'top';

      return (
        <section
          aria-label={ad.title}
          className={`rounded-2xl overflow-hidden border grid grid-cols-1 lg:grid-cols-12 items-stretch ${
            isDarkSurface
              ? 'border-stone-800 bg-stone-950 text-white'
              : 'border-stone-200 bg-white text-stone-950'
          }`}
        >
          <div
            className={`lg:col-span-7 min-h-[220px] lg:min-h-[270px] bg-stone-100 overflow-hidden ${
              variant === 'bottom' ? 'lg:order-2' : ''
            }`}
          >
            <ProductImage
              src={ad.imageUrl}
              alt={ad.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className={`lg:col-span-5 p-6 lg:p-9 flex flex-col justify-center space-y-3.5 ${
              variant === 'bottom' ? 'lg:order-1' : ''
            }`}
          >
            {(ad.badgeText || linkedProduct) && (
              <div
                className={`flex flex-wrap items-center gap-2 text-xs font-bold ${
                  isDarkSurface ? 'text-rose-300' : 'text-rose-700'
                }`}
              >
                {ad.badgeText && <span>{ad.badgeText}</span>}
                {ad.badgeText && linkedProduct && <span aria-hidden="true">·</span>}
                {linkedProduct && (
                  <span className="font-mono tabular-nums">
                    {getEffectivePrice(linkedProduct).toFixed(2)} {settings.currency}
                  </span>
                )}
              </div>
            )}

            <h2
              className="text-xl sm:text-2xl font-extrabold leading-snug"
              style={{ textWrap: 'balance' }}
            >
              {ad.title}
            </h2>

            {ad.subtitle && (
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  isDarkSurface ? 'text-stone-300' : 'text-stone-600'
                }`}
              >
                {ad.subtitle}
              </p>
            )}

            {linkedProduct && (
              <p
                className={`text-xs ${
                  isDarkSurface ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                المنتج المشمول: <strong className={isDarkSurface ? 'text-white' : 'text-stone-900'}>{linkedProduct.name}</strong>
              </p>
            )}

            {ad.linkType !== 'none' && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleAdNavigate(ad)}
                  className={`px-5 py-2.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    isDarkSurface
                      ? 'bg-rose-700 hover:bg-rose-600 text-white'
                      : 'bg-stone-900 hover:bg-rose-700 text-white'
                  }`}
                >
                  <span>{ad.ctaText || 'تسوق الآن'}</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>
      );
    }

    return (
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {zoneAds.slice(0, 2).map((ad) => {
          const linkedProduct =
            ad.linkType === 'product' && ad.targetProductId
              ? products.find((p) => p.id === ad.targetProductId)
              : null;
          return (
            <div
              key={ad.id}
              className="relative aspect-[16/9] rounded-2xl overflow-hidden border border-stone-200 bg-stone-900 group"
            >
              <ProductImage
                src={ad.imageUrl}
                alt={ad.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col justify-end p-5 sm:p-6 text-white space-y-2">
                {(ad.badgeText || linkedProduct) && (
                  <p className="text-xs font-bold text-rose-300 flex items-center gap-2">
                    {ad.badgeText && <span>{ad.badgeText}</span>}
                    {ad.badgeText && linkedProduct && <span aria-hidden="true">·</span>}
                    {linkedProduct && (
                      <span className="font-mono tabular-nums">
                        {getEffectivePrice(linkedProduct).toFixed(2)} {settings.currency}
                      </span>
                    )}
                  </p>
                )}
                <h3
                  className="text-lg sm:text-xl font-extrabold leading-snug"
                  style={{ textWrap: 'balance' }}
                >
                  {ad.title}
                </h3>
                {ad.subtitle && (
                  <p className="text-xs text-stone-200 line-clamp-2 max-w-md">{ad.subtitle}</p>
                )}
                {ad.linkType !== 'none' && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleAdNavigate(ad)}
                      className="px-4 py-2 rounded-lg bg-white hover:bg-rose-700 text-stone-950 hover:text-white text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <span>{ad.ctaText || 'تسوق الآن'}</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F5] text-stone-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="bg-white/95 backdrop-blur-md border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            onClick={() => {
              setSubType('الكل');
            }}
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={BRAND_LOGO}
              alt={`شعار ${settings.storeName}`}
              className="w-9 h-9 rounded-xl object-contain shrink-0"
            />
            <span>{settings.storeName}</span>
          </Link>

          <nav
            aria-label="أقسام المتجر"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-stone-600 overflow-x-auto"
          >
            {navbarItems.map((item) => {
              const isActive =
                activeRouteDef.slug === item.slug ||
                (item.slug !== 'home' &&
                  mainSection === item.mainSection &&
                  subCategory === item.subCategory);
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  onClick={() => {
                    setMainSection(item.mainSection);
                    setSubCategory(item.subCategory);
                    setSubType('الكل');
                  }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? 'border-rose-700 text-stone-950 font-bold'
                      : 'border-transparent hover:text-stone-950'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3.5 sm:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                if (customerProfile) {
                  setCustomerName(customerProfile.customer.fullName || customerName);
                  setCustomerPhone(customerProfile.customer.phone || customerPhone);
                  setCustomerAddress(customerProfile.customer.shippingAddress || customerAddress);
                  if (customerProfile.customer.shippingZoneId) {
                    setSelectedZoneId(customerProfile.customer.shippingZoneId);
                  }
                }
                setCartOpen(true);
              }}
              aria-label="سلة التسوق"
              title="سلة التسوق"
              className="relative p-1.5 text-rose-600 hover:text-rose-700 transition cursor-pointer"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -left-1.5 min-w-4 h-4 px-1 rounded-full bg-stone-950 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setAccountModalTab('overview');
                if (customerToken) onCustomerRefresh();
                setAccountModalOpen(true);
              }}
              className="py-1.5 text-xs sm:text-sm font-bold text-stone-800 hover:text-rose-700 transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4.5 h-4.5 text-rose-600 shrink-0" />
              <span className="max-w-[90px] truncate">
                {customerProfile ? customerProfile.customer.fullName.split(' ')[0] : 'حسابي'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Split-Screen Boutique Hero */}
      <section className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
              {(() => {
                const isHome = activeRouteDef.slug === 'home';
                const heroKicker = isHome
                  ? settings.heroKicker !== undefined
                    ? settings.heroKicker
                    : activeSectionSeo.kicker || 'تشكيلة 2026 · نسائي · رجالي · أطفال'
                  : activeSectionSeo.kicker ||
                    (settings.heroKicker !== undefined
                      ? settings.heroKicker
                      : 'تشكيلة 2026 · نسائي · رجالي · أطفال');

                const heroTitle =
                  isHome && settings.heroTitle?.trim()
                    ? settings.heroTitle
                    : activeSectionSeo.h1;

                const heroSubtitle = isHome
                  ? settings.heroSubtitle !== undefined
                    ? settings.heroSubtitle
                    : activeSectionSeo.subtitle || activeSectionSeo.description
                  : activeSectionSeo.subtitle || activeSectionSeo.description;

                const primaryText =
                  !isHome && activeSectionSeo.ctaText?.trim()
                    ? activeSectionSeo.ctaText
                    : settings.heroPrimaryText !== undefined
                      ? settings.heroPrimaryText
                      : 'تسوق التشكيلة النسائية';
                const primaryTarget =
                  !isHome && activeSectionSeo.ctaText?.trim() && activeSectionSeo.ctaTarget
                    ? activeSectionSeo.ctaTarget
                    : settings.heroPrimaryTarget || 'women';

                const secondaryText =
                  settings.heroSecondaryText !== undefined
                    ? settings.heroSecondaryText
                    : 'قسم الرجالي';
                const tertiaryText =
                  settings.heroTertiaryText !== undefined
                    ? settings.heroTertiaryText
                    : 'عرض التخفيضات ←';

                return (
                  <>
                    {heroKicker.trim() && (
                      <p className="text-xs font-bold tracking-wide text-rose-700">{heroKicker}</p>
                    )}
                    <h1
                      className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-stone-950 leading-[1.2]"
                      style={{ textWrap: 'balance' }}
                    >
                      {heroTitle}
                    </h1>
                    {heroSubtitle.trim() && (
                      <p className="text-sm text-stone-600 leading-relaxed max-w-md">
                        {heroSubtitle}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {primaryText.trim() && (
                        <button
                          type="button"
                          onClick={() => navigateToSectionSlug(primaryTarget)}
                          className="px-5 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition whitespace-nowrap cursor-pointer"
                        >
                          {primaryText}
                        </button>
                      )}
                      {secondaryText.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            navigateToSectionSlug(settings.heroSecondaryTarget || 'men')
                          }
                          className="px-5 py-2.5 rounded-lg border border-stone-300 hover:border-stone-900 text-stone-900 text-xs font-bold transition whitespace-nowrap cursor-pointer"
                        >
                          {secondaryText}
                        </button>
                      )}
                      {tertiaryText.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            navigateToSectionSlug(settings.heroTertiaryTarget || 'offers')
                          }
                          className="px-4 py-2.5 text-xs font-bold text-rose-700 hover:text-rose-900 transition whitespace-nowrap cursor-pointer"
                        >
                          {tertiaryText}
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Hero Right/Visual Stage: Active Hero Slider OR Section Cover OR Classic Editorial Photo */}
            <div
              onMouseEnter={() => setHeroSliderPaused(true)}
              onMouseLeave={() => setHeroSliderPaused(false)}
              className="lg:col-span-7 min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden bg-stone-900 border border-stone-200 relative group"
            >
              {activeRouteDef.slug !== 'home' && activeSectionSeo.ogImage ? (
                <ProductImage
                  src={activeSectionSeo.ogImage}
                  alt={activeSectionSeo.h1}
                  className="w-full h-full object-cover"
                />
              ) : heroSliderAds.length > 0 ? (() => {
                const activeSlide = heroSliderAds[heroSlideIdx] || heroSliderAds[0];
                const linkedProd =
                  activeSlide.linkType === 'product' && activeSlide.targetProductId
                    ? products.find((p) => p.id === activeSlide.targetProductId)
                    : null;

                return (
                  <>
                    <ProductImage
                      src={activeSlide.imageUrl}
                      alt={activeSlide.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-5 sm:p-7 text-white">
                      <div className="max-w-lg space-y-2">
                        {(activeSlide.badgeText || linkedProd) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-rose-300">
                            {activeSlide.badgeText && <span>{activeSlide.badgeText}</span>}
                            {activeSlide.badgeText && linkedProd && <span aria-hidden="true">·</span>}
                            {linkedProd && (
                              <span className="font-mono tabular-nums">
                                {linkedProd.name} · {getEffectivePrice(linkedProd).toFixed(2)}{' '}
                                {settings.currency}
                              </span>
                            )}
                          </div>
                        )}
                        <h2
                          className="text-xl sm:text-2xl font-extrabold leading-snug"
                          style={{ textWrap: 'balance' }}
                        >
                          {activeSlide.title}
                        </h2>
                        {activeSlide.subtitle && (
                          <p className="text-xs sm:text-sm text-stone-200 leading-relaxed line-clamp-2">
                            {activeSlide.subtitle}
                          </p>
                        )}
                        {activeSlide.linkType !== 'none' && (
                          <div className="pt-1.5">
                            <button
                              type="button"
                              onClick={() => handleAdNavigate(activeSlide)}
                              className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <span>{activeSlide.ctaText || 'تسوق الآن'}</span>
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {heroSliderAds.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="الشريحة السابقة"
                          onClick={() =>
                            setHeroSlideIdx(
                              (prev) => (prev - 1 + heroSliderAds.length) % heroSliderAds.length
                            )
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="الشريحة التالية"
                          onClick={() =>
                            setHeroSlideIdx((prev) => (prev + 1) % heroSliderAds.length)
                          }
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <div className="absolute bottom-4 left-5 flex items-center gap-1.5">
                          {heroSliderAds.map((slide, idx) => (
                            <button
                              key={slide.id}
                              type="button"
                              aria-label={`الانتقال إلى الإعلان ${idx + 1}`}
                              onClick={() => setHeroSlideIdx(idx)}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === heroSlideIdx
                                  ? 'w-6 bg-white'
                                  : 'w-2 bg-white/45 hover:bg-white/75'
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </>
                );
              })() : (
                <ProductImage
                  src={HERO_IMAGE}
                  alt={`عرض تشكيلة متجر ${settings.storeName}`}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalog Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex-1 w-full space-y-6">
        {/* Fixed Ad Zone 1: Above Catalog (Appears only if active ads exist in home_top) */}
        {renderFixedAdZone(homeTopAds, 'top')}
        {/* Filter Toolbar (Categories, Size, Sort, Size Guide) */}
        <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Sub-category segmented buttons */}
            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg overflow-x-auto max-w-full">
              {(mainSection === 'ملابس'
                ? ['الكل', ...storeCategories.filter((c) => c.parentGroup === 'ملابس').map((c) => c.name)]
                : ['الكل', ...storeCategories.map((c) => c.name)]
              ).map((cat) => {
                const catObj = storeCategories.find((c) => c.name === cat);
                const isSelected =
                  cat === 'الكل'
                    ? subCategory === 'الكل' &&
                      (mainSection === 'الكل' || mainSection === 'ملابس' || mainSection === 'تخفيضات')
                    : subCategory === cat || mainSection === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      if (cat === 'الكل') {
                        selectMainSection(mainSection === 'ملابس' ? 'ملابس' : 'الكل', 'الكل');
                      } else if (catObj) {
                        if (catObj.parentGroup === 'أحذية' || catObj.parentGroup === 'إكسسوارات') {
                          selectMainSection(
                            catObj.parentGroup,
                            catObj.name === catObj.parentGroup ? 'الكل' : catObj.name
                          );
                        } else if (catObj.parentGroup === 'ملابس') {
                          selectMainSection('ملابس', catObj.name);
                        } else {
                          selectMainSection(catObj.name, catObj.name);
                        }
                      } else {
                        selectMainSection('ملابس', cat);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                      isSelected
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Size, color, sort, compare, size guide, wishlist, track order */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-semibold text-stone-700 focus:outline-none focus:border-stone-900 whitespace-nowrap"
              >
                <option value="الكل">كل المقاسات</option>
                {availableSizes.map((sz) => (
                  <option key={sz} value={sz}>
                    مقاس {sz}
                  </option>
                ))}
              </select>

              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-semibold text-stone-700 focus:outline-none focus:border-stone-900 whitespace-nowrap"
              >
                <option value="الكل">كل الألوان</option>
                {availableColors.map((c) => (
                  <option key={c.name} value={c.name}>
                    لون {c.name}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-semibold text-stone-700 focus:outline-none focus:border-stone-900 whitespace-nowrap"
              >
                <option value="default">الأحدث</option>
                <option value="price-asc">السعر: من الأقل للأعلى</option>
                <option value="price-desc">السعر: من الأعلى للأقل</option>
                <option value="discount">الأعلى خصماً</option>
              </select>

              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  compareProducts.length > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>مقارنة المنتجات</span>
                {compareProducts.length > 0 && (
                  <span className="font-mono tabular-nums text-rose-700">
                    ({compareProducts.length})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Ruler className="w-3.5 h-3.5" />
                دليل المقاسات
              </button>

              <button
                type="button"
                onClick={() => setWishlistOpen(true)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  wishlist.length > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${wishlist.length > 0 ? 'fill-rose-600 text-rose-600' : ''}`} />
                <span>المفضلة</span>
                {wishlist.length > 0 && (
                  <span className="font-mono tabular-nums text-rose-700">
                    ({wishlist.length})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('/track-order')}
                className="px-3.5 py-2 rounded-lg border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PackageSearch className="w-3.5 h-3.5" />
                <span>تتبع الطلب</span>
              </button>
            </div>
          </div>

          {activeSubTypes.length > 0 && (
            <div className="pt-3 border-t border-stone-100 flex items-center gap-2 overflow-x-auto">
              <span className="text-xs text-stone-400 font-semibold shrink-0">التصنيف الفرعي:</span>
              {activeSubTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSubType(t)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    subType === t
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dedicated Separate Search Bar with Autocomplete */}
        <div ref={searchBoxRef} className="relative">
          <div className="bg-white rounded-xl border border-stone-200 focus-within:border-stone-900 transition flex items-center px-4 py-1.5 shadow-2xs">
            <Search className="w-4 h-4 text-stone-400 shrink-0 ml-3 pointer-events-none" />
            <input
              type="text"
              role="combobox"
              aria-expanded={searchFocused}
              aria-autocomplete="list"
              value={search}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchFocused(true);
                setHighlightedIdx(-1);
              }}
              onKeyDown={(e) => {
                if (!searchFocused) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlightedIdx((prev) =>
                    prev < autocompleteSuggestions.length - 1 ? prev + 1 : 0
                  );
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightedIdx((prev) =>
                    prev > 0 ? prev - 1 : autocompleteSuggestions.length - 1
                  );
                } else if (e.key === 'Enter' && highlightedIdx >= 0) {
                  e.preventDefault();
                  const chosen = autocompleteSuggestions[highlightedIdx];
                  if (chosen) {
                    setSearch(chosen.name);
                    setSearchFocused(false);
                    setHighlightedIdx(-1);
                  }
                } else if (e.key === 'Escape') {
                  setSearchFocused(false);
                  setHighlightedIdx(-1);
                }
              }}
              placeholder="ابحث بالاسم، اللون، التصنيف، أو كود القطعة (مع إكمال تلقائي)..."
              className="w-full py-2 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setHighlightedIdx(-1);
                }}
                aria-label="مسح البحث"
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {searchFocused && (autocompleteSuggestions.length > 0 || keywordSuggestions.length > 0) && (
            <div
              role="listbox"
              className="absolute inset-x-0 top-full mt-2 bg-white rounded-xl border border-stone-200 shadow-xl z-30 overflow-hidden"
            >
              {keywordSuggestions.length > 0 && (
                <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-100 flex items-center gap-2 overflow-x-auto">
                  <span className="text-[11px] font-bold text-stone-400 shrink-0">
                    اقتراحات سريعة:
                  </span>
                  {keywordSuggestions.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearch(term);
                        setSearchFocused(false);
                      }}
                      className="px-2.5 py-1 rounded-md bg-white border border-stone-200 hover:border-stone-900 text-xs font-semibold text-stone-700 whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              )}

              {autocompleteSuggestions.length > 0 ? (
                <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                  {autocompleteSuggestions.map((item, idx) => {
                    const isHighlighted = idx === highlightedIdx;
                    return (
                      <div
                        key={item.id}
                        role="option"
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setHighlightedIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearch(item.name);
                          setSearchFocused(false);
                          setHighlightedIdx(-1);
                        }}
                        className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition ${
                          isHighlighted ? 'bg-stone-100' : 'hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-lg overflow-hidden border border-stone-200 bg-stone-100 shrink-0">
                            <ProductImage src={item.imageUrl} alt={item.name} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-stone-900 truncate">{item.name}</p>
                            <p className="text-[11px] text-stone-500 truncate">
                              {item.category} · {item.subType} · {item.color} ·{' '}
                              <span className="font-mono">{item.code}</span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono tabular-nums text-xs font-extrabold text-rose-700">
                            {getEffectivePrice(item).toFixed(2)} {settings.currency}
                          </span>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setSearchFocused(false);
                              openProductQuickView(item);
                            }}
                            className="px-2.5 py-1 rounded-md border border-stone-200 bg-white hover:border-stone-900 text-[11px] font-bold text-stone-700 cursor-pointer"
                          >
                            معاينة
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="px-4 py-6 text-center text-xs text-stone-500">
                  لا توجد نتائج مطابقة لعبارة البحث "{search}"
                </div>
              )}
            </div>
          )}
        </div>

        {/* Personalized Recommendations Strip for Signed-In Customers */}
        {customerProfile && customerProfile.recommendations.length > 0 && (
          <section className="bg-white rounded-2xl border border-rose-200/80 p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-stone-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-rose-700" />
                  مختارات مقترحة خصيصاً لك يا {customerProfile.customer.fullName.split(' ')[0]}
                </h2>
                <p className="text-[11px] text-stone-500">
                  مبنية على مفضلتك، تصفحك، ومشترياتك · رصيدك الحالي:{' '}
                  <strong className="font-mono text-rose-700">
                    {customerProfile.loyalty.points} نقطة ولاء
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccountModalTab('loyalty');
                  setAccountModalOpen(true);
                }}
                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
              >
                عرض التوصيات وحسابي ←
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {customerProfile.recommendations.slice(0, 4).map((rec) => (
                <div
                  key={`rec-${rec.id}`}
                  className="p-3 rounded-xl border border-stone-200 hover:border-rose-300 bg-stone-50/50 flex items-center gap-3 transition"
                >
                  <button
                    type="button"
                    onClick={() => openProductQuickView(rec)}
                    className="w-14 h-14 rounded-lg overflow-hidden bg-stone-100 shrink-0 cursor-pointer"
                  >
                    <ProductImage src={rec.imageUrl} alt={rec.name} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-rose-700 truncate">{rec.matchReason}</p>
                    <p className="text-xs font-bold text-stone-900 truncate">{rec.name}</p>
                    <div className="flex items-center justify-between gap-1 mt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono tabular-nums text-xs font-extrabold text-stone-950">
                          {getEffectivePrice(rec).toFixed(2)} {settings.currency}
                        </span>
                        {rec.ratingCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {rec.avgRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(rec)}
                        className="px-2 py-0.5 rounded bg-stone-900 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        + سلة
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section heading */}
        <div className="flex items-baseline justify-between border-b border-stone-200 pb-3">
          <h2 className="text-xl font-extrabold text-stone-900">{sectionTitle}</h2>
          <span className="text-xs font-semibold text-stone-500 tabular-nums">
            {filteredProducts.length} قطعة
          </span>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-xl border border-stone-200 overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-stone-200" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 bg-stone-200 rounded w-1/2" />
                  <div className="h-4 bg-stone-200 rounded w-4/5" />
                  <div className="h-4 bg-stone-200 rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white rounded-xl border border-stone-200 py-16 text-center space-y-2">
            <p className="text-sm font-bold text-stone-700">لا توجد منتجات مطابقة لخيارات البحث الحالية</p>
            <button
              type="button"
              onClick={() => {
                setMainSection('الكل');
                setSubCategory('الكل');
                setSubType('الكل');
                setSizeFilter('الكل');
                setColorFilter('الكل');
                setSearch('');
              }}
              className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              إعادة ضبط الفلاتر
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredProducts.map((p) => {
              const variants = p.variants || [];
              const selectedVariant = resolveSelectedVariant(p);
              const activeStock = selectedVariant ? selectedVariant.stock : p.stock;
              const productOutOfStock = p.stock <= 0;
              const variantOutOfStock = activeStock <= 0;

              const effectivePrice = selectedVariant
                ? getVariantEffectivePrice(selectedVariant, p)
                : getEffectivePrice(p);
              const baseComparePrice = selectedVariant ? selectedVariant.price : p.price;
              const activeDiscountPct =
                selectedVariant && selectedVariant.discountPercent > 0
                  ? selectedVariant.discountPercent
                  : p.badge === 'عرض' && p.discountPercent > 0
                    ? p.discountPercent
                    : 0;
              const hasOffer = activeDiscountPct > 0 || effectivePrice < baseComparePrice;
              const isFav = wishlist.includes(p.id);
              const highlightLabel =
                activeDiscountPct > 0
                  ? `خصم ${activeDiscountPct}%`
                  : p.badge === 'جديد'
                    ? 'جديد'
                    : p.badge === 'الأكثر مبيعاً' || (p.ratingCount ?? 0) > 0
                      ? 'الأكثر مبيعاً'
                      : null;

              return (
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md group"
                >
                  <div className="aspect-[4/3] bg-stone-100 relative overflow-hidden">
                    <button
                      type="button"
                      onClick={() => openProductQuickView(p)}
                      className="w-full h-full block cursor-pointer"
                    >
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    {/* Vertical Stack of Circular Overlay Icons (Wishlist, Quick View, Additional Details, Compare) */}
                    <div className="absolute top-3 left-3 flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        aria-label="إضافة إلى المفضلة"
                        title="إضافة إلى المفضلة"
                        className={`w-8 h-8 rounded-full bg-white/95 border border-stone-200/80 shadow-xs flex items-center justify-center transition cursor-pointer ${
                          isFav ? 'text-rose-600' : 'text-stone-600 hover:text-rose-600'
                        }`}
                      >
                        <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openProductQuickView(p)}
                        aria-label="معاينة سريعة"
                        title="معاينة سريعة"
                        className="w-8 h-8 rounded-full bg-white/95 border border-stone-200/80 shadow-xs text-stone-600 hover:text-stone-950 flex items-center justify-center transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailsModalProduct(p)}
                        aria-label="تفاصيل المنتج الإضافية"
                        title="تفاصيل المنتج الإضافية"
                        className={`w-8 h-8 rounded-full border shadow-xs flex items-center justify-center transition cursor-pointer ${
                          p.details && p.details.trim()
                            ? 'bg-white/95 border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'bg-white/95 border-stone-200/80 text-stone-500 hover:text-stone-950'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompareProduct(p.id)}
                        aria-label={
                          compareIds.includes(p.id)
                            ? 'إزالة من المقارنة'
                            : 'إضافة إلى المقارنة'
                        }
                        title={
                          compareIds.includes(p.id)
                            ? 'إزالة من المقارنة'
                            : 'إضافة إلى المقارنة'
                        }
                        className={`w-8 h-8 rounded-full border shadow-xs flex items-center justify-center transition cursor-pointer ${
                          compareIds.includes(p.id)
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white/95 border-stone-200/80 text-stone-600 hover:text-stone-950'
                        }`}
                      >
                        <Scale className="w-4 h-4" />
                      </button>
                    </div>

                    {productOutOfStock && (
                      <div className="absolute inset-0 bg-stone-950/60 flex items-center justify-center text-white text-xs font-bold">
                        نفدت الكمية
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-stone-400 font-medium truncate">
                          {p.category} · {p.subType}
                        </span>
                        {highlightLabel && (
                          <span
                            className={`font-bold shrink-0 tabular-nums ${
                              activeDiscountPct > 0
                                ? 'text-rose-700'
                                : p.badge === 'جديد'
                                  ? 'text-emerald-700'
                                  : 'text-amber-600'
                            }`}
                          >
                            {highlightLabel}
                          </span>
                        )}
                      </div>

                      <h3 className="font-extrabold text-stone-950 text-[15px] leading-snug line-clamp-1">
                        <Link
                          to={`/product/${encodeURIComponent(p.code)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openProductQuickView(p);
                          }}
                          className="text-right hover:text-rose-700 transition cursor-pointer"
                        >
                          {p.name}
                        </Link>
                      </h3>

                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span className="truncate">
                          المقاس {selectedVariant?.size || p.size} ·{' '}
                          {selectedVariant?.color || p.color}
                        </span>
                        {(p.ratingCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 tabular-nums shrink-0">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {(p.avgRating ?? 0).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex flex-col items-start leading-tight min-w-0">
                        <span className="font-mono tabular-nums font-extrabold text-base sm:text-[17px] text-stone-950 whitespace-nowrap">
                          {effectivePrice.toFixed(2)} {settings.currency}
                        </span>
                        {hasOffer && (
                          <span className="font-mono tabular-nums text-xs text-stone-400 line-through whitespace-nowrap mt-0.5">
                            {baseComparePrice.toFixed(2)} {settings.currency}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={variantOutOfStock}
                        onClick={() => addToCart(p, selectedVariant || undefined)}
                        className="px-4 py-2 rounded-full bg-stone-950 hover:bg-rose-700 disabled:bg-stone-200 disabled:text-stone-400 text-white text-xs font-bold transition whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                      >
                        {variantOutOfStock ? 'نفد الخيار' : 'أضف للسلة'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Fixed Ad Zone 2: Below Catalog (Appears only if active ads exist in home_bottom) */}
        {renderFixedAdZone(homeBottomAds, 'bottom')}
      </main>

      {/* Clean 3-Column Trust Highlights Strip Above Footer */}
      <section className="bg-white border-t border-stone-200 py-8 mt-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex items-start gap-3.5">
            <RefreshCw className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">استبدال واسترجاع مرن</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                إمكانية استبدال المقاس أو الموديل خلال 7 أيام من تاريخ الاستلام بكل سهولة.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Truck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">توصيل سريع وتتبع فوري</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                الدفع عند الاستلام مع إمكانية متابعة حالة الشحنة عبر رقم الطلب.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <ShieldCheck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-950">خامات مختارة بعناية</h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                فحص جودة لكل قطعة قبل التغليف لضمان مطابقة المقاس واللون.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Charcoal Editorial Footer */}
      <footer className="bg-[#111119] text-stone-300 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs">
            <span className="font-extrabold text-white">أقسام المتجر:</span>
            {navbarItems.map((nav) => (
              <Link key={`f-nav-${nav.id}`} to={nav.path} className="hover:text-white transition whitespace-nowrap">
                {nav.label}
              </Link>
            ))}
            {storeCategories.map((cat) => (
              <Link
                key={`f-cat-${cat.id}`}
                to={`/section/${cat.slug}`}
                className="hover:text-white transition whitespace-nowrap"
              >
                {cat.name}
              </Link>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10 text-xs text-stone-400">
            <p>© 2026 {settings.storeName} للأزياء · جميع الحقوق محفوظة</p>
          </div>
        </div>
      </footer>

      {/* Slide-over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col border-r border-stone-200 shadow-2xl">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="font-extrabold text-stone-900 text-base">سلة التسوق وإتمام الطلب</h3>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {confirmedOrder ? (
                <div className="py-10 text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h4 className="text-lg font-extrabold text-stone-900">
                    تم تأكيد طلبك بنجاح
                  </h4>
                  <p className="text-xs text-stone-600">
                    رقم الطلب:{' '}
                    <span className="font-mono font-bold text-stone-950">
                      {confirmedOrder.orderNumber}
                    </span>{' '}
                    · الإجمالي:{' '}
                    <span className="font-mono font-bold text-rose-700">
                      {confirmedOrder.total.toFixed(2)} {settings.currency}
                    </span>
                  </p>
                  <p className="text-xs text-stone-500">
                    سيقوم فريق التوصيل بالتواصل معك على الرقم {confirmedOrder.phone} لتأكيد موعد التسليم.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ordNo = confirmedOrder.orderNumber;
                        setConfirmedOrder(null);
                        setCartOpen(false);
                        navigate(`/track-order?order=${encodeURIComponent(ordNo)}`);
                      }}
                      className="px-4 py-2.5 rounded-lg border border-stone-300 hover:border-stone-900 text-stone-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5 text-rose-700" />
                      تتبع الطلب الآن
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedOrder(null);
                        setCartOpen(false);
                      }}
                      className="px-5 py-2.5 rounded-lg bg-stone-900 text-white text-xs font-bold cursor-pointer"
                    >
                      متابعة التسوق
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center text-stone-400 space-y-2">
                  <ShoppingBag className="w-10 h-10 mx-auto opacity-40" />
                  <p className="text-sm font-semibold text-stone-600">سلة التسوق فارغة</p>
                  <p className="text-xs">أضف القطع التي تعجبك من المتجر لإتمام الطلب.</p>
                </div>
              ) : (
                <>
                  {/* Cart items WITH product images */}
                  <div className="divide-y divide-stone-100">
                    {cart.map((item) => (
                      <div
                        key={`${item.id}-${item.variantId ?? `${item.size}-${item.color}`}`}
                        className="py-3 flex items-center gap-3"
                      >
                        <div className="w-16 h-16 rounded-lg overflow-hidden border border-stone-200 shrink-0 bg-stone-100">
                          <ProductImage src={item.imageUrl} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-stone-900 truncate">{item.name}</h4>
                          <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
                            {item.colorHex && (
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-stone-300 inline-block shrink-0"
                                style={{ backgroundColor: item.colorHex }}
                              />
                            )}
                            <span>
                              مقاس {item.size} · {item.color}
                            </span>
                          </p>
                          <p className="font-mono tabular-nums text-xs font-bold text-rose-700 mt-0.5">
                            {(item.price * item.qty).toFixed(2)} {settings.currency}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 border border-stone-200 rounded-lg p-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.id, item.variantId, item.size, item.color, -1)
                            }
                            className="w-6 h-6 rounded hover:bg-stone-100 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-mono font-bold tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.id, item.variantId, item.size, item.color, 1)
                            }
                            className="w-6 h-6 rounded hover:bg-stone-100 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Checkout Form */}
                  <form onSubmit={handleCheckout} className="space-y-3 pt-4 border-t border-stone-200">
                    <h4 className="text-xs font-extrabold text-stone-900">بيانات التوصيل والاستلام</h4>
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        الاسم الكامل
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="مثال: سارة الأحمد"
                        className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-stone-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          رقم الهاتف (لنقاط الولاء والتواصل)
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="tel"
                            required
                            value={customerPhone}
                            onChange={(e) => {
                              setCustomerPhone(e.target.value);
                              setLoyaltyLookup(null);
                              setRedeemPoints(0);
                            }}
                            placeholder="09xxxxxxxx"
                            className="flex-1 min-w-0 px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono focus:outline-none focus:border-stone-900"
                          />
                          <button
                            type="button"
                            disabled={checkingLoyalty}
                            onClick={handleLookupLoyalty}
                            className="px-2.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                          >
                            {checkingLoyalty ? '...' : 'نقاطي'}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          منطقة التوصيل
                        </label>
                        <select
                          value={selectedZone?.id || ''}
                          onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-stone-900"
                        >
                          {deliveryZones.length === 0 ? (
                            <option value="">وسط المدينة (3 {settings.currency})</option>
                          ) : (
                            deliveryZones.map((zone) => (
                              <option key={zone.id} value={zone.id}>
                                {zone.name} ({zone.fee} {settings.currency} · {zone.estimatedTime})
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Loyalty Lookup Box */}
                    {loyaltyLookup && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-950 flex items-center gap-1.5">
                            <Award className="w-4 h-4 text-amber-700" />
                            {loyaltyLookup.found
                              ? `رصيدك: ${loyaltyLookup.points} نقطة (${loyaltyLookup.tier})`
                              : 'عضو جديد في برنامج الولاء'}
                          </span>
                          {loyaltyLookup.found && (
                            <span className="font-mono text-[11px] font-bold text-emerald-700">
                              قيمة {(loyaltyLookup.points * pointValue).toFixed(2)}{' '}
                              {settings.currency}
                            </span>
                          )}
                        </div>
                        {loyaltyLookup.found && loyaltyLookup.points >= minRedeem && (
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-200/80">
                            <span className="text-[11px] text-amber-900">استبدال نقاط للخصم:</span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={loyaltyLookup.points}
                                step={5}
                                value={redeemPoints}
                                onChange={(e) =>
                                  setRedeemPoints(Math.max(0, Number(e.target.value) || 0))
                                }
                                className="w-20 px-2 py-1 bg-white border border-amber-300 rounded-md text-xs font-mono font-bold text-left"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setRedeemPoints(redeemPoints > 0 ? 0 : loyaltyLookup.points)
                                }
                                className="px-2.5 py-1 rounded-md bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {redeemPoints > 0 ? 'إلغاء' : 'استبدال'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        العنوان التفصيلي
                      </label>
                      <input
                        type="text"
                        required
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="الحي، الشارع، البناء..."
                        className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-stone-900"
                      />
                    </div>

                    {/* Coupon Code Input */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-stone-600">
                        كوبون الخصم (اختياري)
                      </label>
                      {appliedCoupon ? (
                        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                          <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                            <Ticket className="w-3.5 h-3.5" />
                            تم تطبيق <span className="font-mono">{appliedCoupon.code}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setAppliedCoupon(null)}
                            className="text-stone-500 hover:text-rose-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            placeholder="أدخل كود الخصم (مثال: MODANA10)"
                            className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono uppercase focus:outline-none focus:border-stone-900"
                          />
                          <button
                            type="button"
                            disabled={checkingCoupon || !couponInput.trim()}
                            onClick={handleApplyCoupon}
                            className="px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            {checkingCoupon ? '...' : 'تطبيق'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Free delivery progress hint */}
                    {freeDeliveryThreshold > 0 && (
                      <div
                        className={`px-3 py-2 rounded-lg border text-[11px] font-semibold flex items-center gap-2 ${
                          qualifiesFreeDelivery
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-stone-50 border-stone-200 text-stone-600'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        {qualifiesFreeDelivery ? (
                          <span>تهانينا! طلبك مؤهل للتوصيل المجاني بالكامل</span>
                        ) : (
                          <span>
                            أضف قطعاً بقيمة{' '}
                            <strong className="font-mono text-stone-900">
                              {(freeDeliveryThreshold - cartSubtotal).toFixed(2)}{' '}
                              {settings.currency}
                            </strong>{' '}
                            للحصول على توصيل مجاني
                          </span>
                        )}
                      </div>
                    )}

                    <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-1.5 text-xs">
                      <div className="flex justify-between text-stone-600">
                        <span>مجموع القطع</span>
                        <span className="font-mono tabular-nums font-bold">
                          {cartSubtotal.toFixed(2)} {settings.currency}
                        </span>
                      </div>
                      {couponDiscountAmount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>خصم الكوبون ({appliedCoupon?.code})</span>
                          <span className="font-mono tabular-nums">
                            -{couponDiscountAmount.toFixed(2)} {settings.currency}
                          </span>
                        </div>
                      )}
                      {loyaltyDiscountAmount > 0 && (
                        <div className="flex justify-between text-amber-700 font-semibold">
                          <span>خصم نقاط الولاء ({effectiveRedeemPoints} نقطة)</span>
                          <span className="font-mono tabular-nums">
                            -{loyaltyDiscountAmount.toFixed(2)} {settings.currency}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-stone-600">
                        <span>
                          أجور التوصيل ({selectedZone?.name || 'وسط المدينة'})
                        </span>
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            qualifiesFreeDelivery ? 'text-emerald-700' : ''
                          }`}
                        >
                          {qualifiesFreeDelivery
                            ? 'مجاني'
                            : `${effectiveDeliveryFee.toFixed(2)} ${settings.currency}`}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-extrabold text-stone-950 pt-2 border-t border-stone-200">
                        <span>الإجمالي عند الاستلام</span>
                        <span className="font-mono tabular-nums text-rose-700">
                          {cartTotal.toFixed(2)} {settings.currency}
                        </span>
                      </div>
                      {expectedEarnPoints > 0 && (
                        <p className="text-[11px] text-amber-700 font-semibold pt-1">
                          ستكسب +{expectedEarnPoints} نقطة ولاء عند استلام الطلب
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full py-3 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-bold text-xs transition cursor-pointer"
                    >
                      {submittingOrder ? 'جارٍ تأكيد الطلب...' : 'تأكيد وإرسال الطلب الآن'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick View Modal */}
      {quickViewProduct && (() => {
        const hasPurchased = Boolean(
          customerProfile?.purchasedProductIds?.includes(quickViewProduct.id)
        );
        const qvVariants = quickViewProduct.variants || [];
        const qvSelected = resolveSelectedVariant(quickViewProduct);
        const qvStock = qvSelected ? qvSelected.stock : quickViewProduct.stock;
        const qvEffPrice = qvSelected
          ? getVariantEffectivePrice(qvSelected, quickViewProduct)
          : getEffectivePrice(quickViewProduct);
        const qvBasePrice = qvSelected ? qvSelected.price : quickViewProduct.price;
        const qvDiscPct =
          qvSelected && qvSelected.discountPercent > 0
            ? qvSelected.discountPercent
            : quickViewProduct.badge === 'عرض' && quickViewProduct.discountPercent > 0
              ? quickViewProduct.discountPercent
              : 0;

        const qvColors: Array<{ color: string; colorHex: string }> = [];
        qvVariants.forEach((v) => {
          if (!qvColors.some((c) => c.color === v.color)) {
            qvColors.push({ color: v.color, colorHex: v.colorHex || '#78716c' });
          }
        });
        const qvSizes = Array.from(new Set(qvVariants.map((v) => v.size)));

        return (
          <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full border border-stone-200 shadow-2xl overflow-hidden max-h-[90vh] grid grid-cols-1 md:grid-cols-2">
              <div className="aspect-[4/3] md:aspect-auto md:min-h-[420px] bg-stone-100">
                <ProductImage src={quickViewProduct.imageUrl} alt={quickViewProduct.name} />
              </div>

              <div className="p-6 flex flex-col justify-between gap-5 overflow-y-auto">
                <div className="space-y-4">
                  {/* Top Meta + Close */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-stone-400 truncate">
                        {quickViewProduct.category} · {quickViewProduct.subType} ·{' '}
                        <span className="font-mono">
                          {qvSelected?.sku || quickViewProduct.code}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={closeProductQuickView}
                        aria-label="إغلاق"
                        className="p-1 text-stone-400 hover:text-stone-900 transition cursor-pointer shrink-0"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-extrabold text-stone-950 leading-snug">
                      {quickViewProduct.name}
                    </h3>

                    {/* Inline Stars + Rating Summary + Square Review Toggle Button */}
                    <div className="flex items-center gap-2.5 pt-0.5">
                      <div className="flex items-center gap-0.5" dir="ltr">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              productRatingStats.ratingCount > 0 &&
                              s <= Math.round(productRatingStats.avgRating)
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-stone-300'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-medium text-stone-500">
                        {productRatingStats.ratingCount > 0
                          ? `${productRatingStats.avgRating.toFixed(1)} (${productRatingStats.ratingCount})`
                          : 'لا توجد تقييمات'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQvDetailsOpen(false);
                          setReviewsDrawerOpen((v) => !v);
                        }}
                        aria-label="عرض وإضافة التقييمات"
                        title="تقييمات العملاء"
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                          reviewsDrawerOpen
                            ? 'border-stone-950 bg-stone-950 text-white'
                            : 'border-stone-200 bg-white text-stone-500 hover:border-stone-900 hover:text-stone-950'
                        }`}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewsDrawerOpen(false);
                          setQvDetailsOpen((v) => !v);
                        }}
                        aria-label="تفاصيل المنتج الإضافية"
                        title="تفاصيل المنتج الإضافية"
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                          qvDetailsOpen
                            ? 'border-rose-700 bg-rose-700 text-white'
                            : 'border-stone-200 bg-white text-stone-500 hover:border-stone-900 hover:text-stone-950'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {qvDetailsOpen ? (
                    <div className="pt-3 border-t border-stone-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-rose-700" />
                          تفاصيل المنتج الإضافية
                        </span>
                        <button
                          type="button"
                          onClick={() => setQvDetailsOpen(false)}
                          className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          العودة للخيارات
                        </button>
                      </div>
                      {quickViewProduct.details && quickViewProduct.details.trim() ? (
                        <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 leading-relaxed whitespace-pre-line max-h-56 overflow-y-auto">
                          {quickViewProduct.details}
                        </div>
                      ) : (
                        <div className="p-6 rounded-xl bg-stone-50 border border-stone-200 text-center text-xs text-stone-500">
                          لا يوجد تفاصيل إضافية لهذا المنتج حالياً.
                        </div>
                      )}
                    </div>
                  ) : reviewsDrawerOpen ? (
                    <div className="pt-3 border-t border-stone-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-stone-900">
                          آراء وتقييمات العملاء ({productRatingStats.ratingCount})
                        </span>
                        <button
                          type="button"
                          onClick={() => setReviewsDrawerOpen(false)}
                          className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          العودة للخيارات
                        </button>
                      </div>

                      {!customerToken || !customerProfile ? (
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-2 text-xs">
                          <span className="text-stone-600">
                            سجّل الدخول لتقييم مشترياتك.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              closeProductQuickView();
                              setAccountModalTab('overview');
                              setAccountModalOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-rose-700 text-white font-bold shrink-0 cursor-pointer"
                          >
                            تسجيل الدخول
                          </button>
                        </div>
                      ) : hasPurchased ? (
                        <form
                          onSubmit={handleSubmitReview}
                          className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-emerald-700">
                              أضف تقييمك (مشتري موثق)
                            </span>
                            <div className="flex items-center gap-0.5" dir="ltr">
                              {[1, 2, 3, 4, 5].map((starVal) => (
                                <button
                                  key={starVal}
                                  type="button"
                                  onClick={() => setReviewRating(starVal)}
                                  aria-label={`تقييم ${starVal} نجوم`}
                                  className="p-0.5 cursor-pointer"
                                >
                                  <Star
                                    className={`w-4 h-4 ${
                                      starVal <= reviewRating
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-stone-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={reviewComment}
                              onChange={(e) => setReviewComment(e.target.value)}
                              placeholder="اكتب تعليقك باختصار..."
                              maxLength={400}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-stone-900"
                            />
                            <button
                              type="submit"
                              disabled={submittingReview}
                              className="px-3 py-1.5 rounded-lg bg-stone-950 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shrink-0 cursor-pointer"
                            >
                              {submittingReview ? '...' : 'نشر'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-[11px] text-stone-500">
                          التقييم متاح حصرياً للعملاء الذين اشتروا هذا المنتج مسبقاً.
                        </p>
                      )}

                      {loadingReviews ? (
                        <p className="text-xs text-stone-400 text-center py-4">جارٍ التحميل...</p>
                      ) : productReviews.length === 0 ? (
                        <p className="text-xs text-stone-400 text-center py-4">
                          لا توجد مراجعات مكتوبة بعد.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-44 overflow-y-auto">
                          {productReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-stone-900">{rev.customerName}</span>
                                <div className="flex items-center gap-0.5" dir="ltr">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`w-3 h-3 ${
                                        s <= rev.rating
                                          ? 'fill-amber-400 text-amber-500'
                                          : 'text-stone-200'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                              {rev.comment && (
                                <p className="text-[11px] text-stone-600 leading-relaxed">
                                  {rev.comment}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Editorial Price Block */}
                      <div className="flex flex-col items-start leading-tight pt-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono tabular-nums text-2xl font-extrabold text-stone-950 whitespace-nowrap">
                            {qvEffPrice.toFixed(2)} {settings.currency}
                          </span>
                          {(qvDiscPct > 0 || qvEffPrice < qvBasePrice) && qvDiscPct > 0 && (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[11px] font-bold">
                              خصم {qvDiscPct}%
                            </span>
                          )}
                        </div>
                        {(qvDiscPct > 0 || qvEffPrice < qvBasePrice) && (
                          <span className="font-mono tabular-nums text-sm text-stone-400 line-through whitespace-nowrap mt-1">
                            {qvBasePrice.toFixed(2)} {settings.currency}
                          </span>
                        )}
                      </div>

                      {qvVariants.length > 0 ? (
                        <div className="pt-3 border-t border-stone-100 space-y-4 text-xs">
                          {/* Minimalist Architectural Color Swatches */}
                          {qvColors.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-stone-500 font-medium">اللون:</span>
                                <span className="font-extrabold text-stone-950">
                                  {qvSelected?.color}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 px-0.5">
                                {qvColors.map((c) => {
                                  const isSel = qvSelected?.color === c.color;
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      title={c.color}
                                      aria-label={`اختيار اللون ${c.color}`}
                                      onClick={() =>
                                        selectVariantOption(quickViewProduct, { color: c.color })
                                      }
                                      className={`w-7 h-7 rounded-full border border-stone-300/80 transition-all cursor-pointer ${
                                        isSel
                                          ? 'ring-2 ring-stone-950 ring-offset-2 scale-105'
                                          : 'hover:scale-110 hover:ring-1 hover:ring-stone-400 hover:ring-offset-1 opacity-90 hover:opacity-100'
                                      }`}
                                      style={{ backgroundColor: c.colorHex }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Refined Matte Size Cells + Inline Size Guide Button */}
                          {qvSizes.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-stone-500 font-medium">المقاس:</span>
                                  <span className="font-extrabold text-stone-950 font-mono">
                                    {qvSelected?.size}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    closeProductQuickView();
                                    setSizeGuideOpen(true);
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:border-stone-950 text-[11px] font-bold text-stone-600 hover:text-stone-950 inline-flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Ruler className="w-3.5 h-3.5" />
                                  <span>دليل المقاسات</span>
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {qvSizes.map((sz) => {
                                  const isSel = qvSelected?.size === sz;
                                  const comboVariant = qvVariants.find(
                                    (v) => v.size === sz && v.color === (qvSelected?.color || '')
                                  );
                                  const anyStockForSize = comboVariant
                                    ? comboVariant.stock > 0
                                    : qvVariants.some((v) => v.size === sz && v.stock > 0);
                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      onClick={() =>
                                        selectVariantOption(quickViewProduct, { size: sz })
                                      }
                                      className={`h-9 min-w-[48px] px-3.5 rounded-lg border text-xs font-mono font-bold tracking-wide transition-all cursor-pointer ${
                                        isSel
                                          ? 'border-stone-950 bg-stone-950 text-white shadow-xs'
                                          : anyStockForSize
                                            ? 'border-stone-200 bg-white text-stone-800 hover:border-stone-950 hover:bg-stone-50'
                                            : 'border-stone-100 bg-stone-50 text-stone-300 line-through'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Subtle Stock Status Line */}
                          <div className="flex items-center gap-2 text-[11px]">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                qvStock > 0 ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            />
                            {qvStock > 0 ? (
                              <span className="text-stone-600 font-semibold">
                                متوفر في المخزون ({qvStock} قطعة)
                              </span>
                            ) : (
                              <span className="text-rose-600 font-bold">
                                نفدت الكمية لهذا الخيار
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="pt-3 border-t border-stone-100 space-y-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 text-stone-600">
                              <span>
                                اللون:{' '}
                                <strong className="text-stone-950">{quickViewProduct.color}</strong>
                              </span>
                              <span className="text-stone-300">|</span>
                              <span>
                                المقاس:{' '}
                                <strong className="text-stone-950 font-mono">
                                  {quickViewProduct.size}
                                </strong>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                closeProductQuickView();
                                setSizeGuideOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:border-stone-950 text-[11px] font-bold text-stone-600 hover:text-stone-950 inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Ruler className="w-3.5 h-3.5" />
                              <span>دليل المقاسات</span>
                            </button>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                quickViewProduct.stock > 0 ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            />
                            <span
                              className={
                                quickViewProduct.stock > 0
                                  ? 'text-stone-600 font-semibold'
                                  : 'text-rose-600 font-bold'
                              }
                            >
                              {quickViewProduct.stock > 0
                                ? `متوفر في المخزون (${quickViewProduct.stock} قطعة)`
                                : 'نفدت الكمية'}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Clean 2-Button Action Row */}
                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={qvStock <= 0}
                    onClick={() => {
                      addToCart(quickViewProduct, qvSelected || undefined);
                      closeProductQuickView();
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-stone-950 hover:bg-rose-700 disabled:bg-stone-200 text-white text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {qvStock > 0 ? 'إضافة إلى السلة' : 'نفدت الكمية لهذا الخيار'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const isInCompare = compareIds.includes(quickViewProduct.id);
                      if (!isInCompare) {
                        addProductToCompare(quickViewProduct.id);
                      }
                      closeProductQuickView();
                      setCompareModalOpen(true);
                    }}
                    className={`px-4 py-3 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      compareIds.includes(quickViewProduct.id)
                        ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                        : 'border-stone-200 hover:border-stone-900 text-stone-700'
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    {compareIds.includes(quickViewProduct.id) ? 'عرض المقارنة' : 'قارن'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Additional Product Details Modal (from Card Icon) */}
      {detailsModalProduct && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="font-extrabold text-stone-900 text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-rose-700" />
                تفاصيل المنتج الإضافية
              </h3>
              <button
                type="button"
                onClick={() => setDetailsModalProduct(null)}
                aria-label="إغلاق"
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200">
                <div className="w-14 h-14 rounded-lg overflow-hidden border border-stone-200 bg-white shrink-0">
                  <ProductImage src={detailsModalProduct.imageUrl} alt={detailsModalProduct.name} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-stone-950 truncate">
                    {detailsModalProduct.name}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate">
                    {detailsModalProduct.category} · {detailsModalProduct.subType} ·{' '}
                    <span className="font-mono">{detailsModalProduct.code}</span>
                  </p>
                </div>
              </div>

              {detailsModalProduct.details && detailsModalProduct.details.trim() ? (
                <div className="p-4 rounded-xl bg-white border border-stone-200 text-xs sm:text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                  {detailsModalProduct.details}
                </div>
              ) : (
                <div className="py-8 px-4 rounded-xl bg-stone-50 border border-stone-200 text-center space-y-1.5">
                  <FileText className="w-7 h-7 text-stone-300 mx-auto" />
                  <p className="text-xs font-bold text-stone-600">
                    لا يوجد تفاصيل إضافية لهذا المنتج حالياً.
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const prod = detailsModalProduct;
                  setDetailsModalProduct(null);
                  openProductQuickView(prod);
                }}
                className="px-4 py-2 rounded-lg bg-stone-950 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                معاينة الخيارات والشراء
              </button>
              <button
                type="button"
                onClick={() => setDetailsModalProduct(null)}
                className="px-4 py-2 rounded-lg border border-stone-200 bg-white text-stone-700 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wishlist Modal */}
      {wishlistOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-stone-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="font-bold text-stone-900 text-sm">قائمة المفضلة</h3>
              <button
                type="button"
                onClick={() => setWishlistOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {wishlistProducts.length === 0 ? (
                <p className="text-center text-xs text-stone-400 py-8">قائمة المفضلة فارغة حالياً.</p>
              ) : (
                wishlistProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-stone-200"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-stone-100">
                      <ProductImage src={p.imageUrl} alt={p.name} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-stone-900 truncate">{p.name}</h4>
                      <p className="font-mono tabular-nums text-xs font-bold text-rose-700">
                        {getEffectivePrice(p).toFixed(2)} {settings.currency}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(p);
                        setWishlistOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-[11px] font-bold cursor-pointer"
                    >
                      للسلة
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(p.id)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Expanded Size Guide Modal (Clothing, Pants, Shoes) */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="font-bold text-stone-900 text-sm">
                دليل المقاسات الشامل (ملابس · بنطلونات · أحذية)
              </h3>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit">
                {(
                  [
                    ['clothing', 'مقاسات الملابس'],
                    ['pants', 'مقاسات البنطلون'],
                    ['shoes', 'مقاسات الأحذية (أطفال/نساء/رجال)'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setSizeGuideTab(tabKey)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      sizeGuideTab === tabKey
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {sizeGuideTab === 'clothing' && (
                <>
                  <table className="w-full text-center text-xs border border-stone-200">
                    <thead className="bg-stone-900 text-white">
                      <tr>
                        <th className="py-2.5 px-3">المقاس</th>
                        <th className="py-2.5 px-3">الصدر (سم)</th>
                        <th className="py-2.5 px-3">الخصر (سم)</th>
                        <th className="py-2.5 px-3">الوزن التقريبي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 tabular-nums">
                      <tr>
                        <td className="py-2 font-bold text-rose-700">XS</td>
                        <td>81 – 85</td>
                        <td>61 – 65</td>
                        <td>44 – 49 كغ</td>
                      </tr>
                      <tr>
                        <td className="py-2 font-bold text-rose-700">S</td>
                        <td>86 – 90</td>
                        <td>66 – 70</td>
                        <td>50 – 58 كغ</td>
                      </tr>
                      <tr>
                        <td className="py-2 font-bold text-rose-700">M</td>
                        <td>91 – 95</td>
                        <td>71 – 75</td>
                        <td>59 – 67 كغ</td>
                      </tr>
                      <tr>
                        <td className="py-2 font-bold text-rose-700">L</td>
                        <td>96 – 101</td>
                        <td>76 – 81</td>
                        <td>68 – 76 كغ</td>
                      </tr>
                      <tr>
                        <td className="py-2 font-bold text-rose-700">XL</td>
                        <td>102 – 108</td>
                        <td>82 – 88</td>
                        <td>77 – 86 كغ</td>
                      </tr>
                      <tr>
                        <td className="py-2 font-bold text-rose-700">XXL / 3XL</td>
                        <td>109 – 120</td>
                        <td>89 – 102</td>
                        <td>87 – 105 كغ</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[11px] text-stone-500 text-center">
                    مقاس Free Size يناسب الأوزان من 55 إلى 85 كغ براحة تامة.
                  </p>
                </>
              )}

              {sizeGuideTab === 'pants' && (
                <table className="w-full text-center text-xs border border-stone-200">
                  <thead className="bg-stone-900 text-white">
                    <tr>
                      <th className="py-2.5 px-3">مقاس البنطلون</th>
                      <th className="py-2.5 px-3">الخصر (سم)</th>
                      <th className="py-2.5 px-3">الأرداف (سم)</th>
                      <th className="py-2.5 px-3">المقاس الحرفي المقابل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 tabular-nums">
                    <tr>
                      <td className="py-2 font-bold text-rose-700">28 – 30</td>
                      <td>71 – 76</td>
                      <td>89 – 94</td>
                      <td>XS – S</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-rose-700">32 – 34</td>
                      <td>81 – 86</td>
                      <td>98 – 103</td>
                      <td>M</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-rose-700">36 – 38</td>
                      <td>91 – 96</td>
                      <td>107 – 112</td>
                      <td>L</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-rose-700">40 – 44</td>
                      <td>101 – 112</td>
                      <td>116 – 126</td>
                      <td>XL – XXL</td>
                    </tr>
                  </tbody>
                </table>
              )}

              {sizeGuideTab === 'shoes' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                      <p className="font-extrabold text-rose-700">أحذية الأطفال (24 – 36)</p>
                      <p className="text-stone-600">طول القدم التقريبي: 15 سم (مقاس 24) حتى 23 سم (مقاس 36).</p>
                    </div>
                    <div className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                      <p className="font-extrabold text-rose-700">أحذية نسائية (37 – 40)</p>
                      <p className="text-stone-600">طول القدم التقريبي: 23.5 سم (37) · 24 سم (38) · 24.8 سم (39) · 25.5 سم (40).</p>
                    </div>
                    <div className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                      <p className="font-extrabold text-rose-700">أحذية رجالية (40 – 44)</p>
                      <p className="text-stone-600">طول القدم التقريبي: 25.5 سم (40) · 26.2 سم (41) · 27 سم (42) · 28.2 سم (44).</p>
                    </div>
                  </div>
                  {sizeGroups.filter((g) => g.categoryHint.includes('أحذية')).length > 0 && (
                    <div className="p-3 rounded-xl border border-stone-200 space-y-2">
                      <p className="text-xs font-bold text-stone-800">قوائم مقاسات الأحذية المعتمدة بالمتجر:</p>
                      {sizeGroups
                        .filter((g) => g.categoryHint.includes('أحذية'))
                        .map((g) => (
                          <div key={g.id} className="text-[11px] flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-stone-700">{g.name}:</span>
                            {g.sizes.map((s) => (
                              <span
                                key={s}
                                className="px-1.5 py-0.5 rounded bg-stone-100 font-mono text-stone-700"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Customer Account Modal (Login / Register / Track Order / Visit Duration / Shipping / Wishlist / Orders / Loyalty & Recommendations) */}
      <CustomerAccountModal
        open={accountModalOpen}
        initialTab={accountModalTab}
        initialTrackOrderNumber={trackOrderNumber}
        onClose={() => setAccountModalOpen(false)}
        customerToken={customerToken}
        profile={customerProfile}
        products={products}
        deliveryZones={deliveryZones}
        settings={settings}
        onAuthSuccess={onCustomerAuthSuccess}
        onProfileUpdated={onCustomerProfileUpdate}
        onLogout={onCustomerLogout}
        onAddToCart={addToCart}
        onToggleWishlist={toggleWishlist}
        onOpenProduct={openProductQuickView}
        onNotify={onNotify}
      />

      {/* Floating Compact Compare Tray (bottom-right, opposite SupportChatWidget on bottom-left) */}
      {compareProducts.length > 0 && !compareModalOpen && (
        <div className="fixed bottom-5 right-5 z-40 max-w-[calc(100vw-11rem)] sm:max-w-lg bg-stone-950 text-white rounded-2xl border border-stone-800 shadow-2xl px-3 py-2 flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5">
            {compareProducts.map((item) => (
              <div key={item.id} className="relative group w-9 h-9 rounded-lg overflow-hidden border border-stone-700 bg-stone-800 shrink-0">
                <ProductImage src={item.imageUrl} alt={item.name} />
                <button
                  type="button"
                  onClick={() => removeProductFromCompare(item.id)}
                  aria-label={`إزالة ${item.name} من المقارنة`}
                  className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCompareModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>قارن الآن</span>
            <span className="font-mono tabular-nums text-rose-200">
              ({compareProducts.length}/4)
            </span>
          </button>

          <button
            type="button"
            onClick={clearCompareProducts}
            aria-label="مسح المقارنة"
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Side-by-Side Product Comparison Modal */}
      <ProductCompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        compareProducts={compareProducts}
        allProducts={products}
        settings={settings}
        wishlist={wishlist}
        resolveSelectedVariant={resolveSelectedVariant}
        onSelectVariantOption={selectVariantOption}
        onAddProductToCompare={addProductToCompare}
        onRemoveProductFromCompare={removeProductFromCompare}
        onClearCompare={clearCompareProducts}
        onAddToCart={addToCart}
        onToggleWishlist={toggleWishlist}
        onOpenQuickView={openProductQuickView}
      />

      {/* Floating Support Chat Widget (Bot Auto-Replies + Human Handoff) */}
      <SupportChatWidget storeName={settings.storeName} />
    </div>
  );
}
