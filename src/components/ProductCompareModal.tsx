import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Eye,
  Heart,
  Plus,
  Scale,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  Product,
  ProductVariant,
  StoreSettings,
  getEffectivePrice,
  getProductPriceRange,
  getVariantEffectivePrice,
} from '../types';
import { ProductImage } from './ProductImage';

interface ProductCompareModalProps {
  open: boolean;
  onClose: () => void;
  compareProducts: Product[];
  allProducts: Product[];
  settings: StoreSettings;
  wishlist: number[];
  resolveSelectedVariant: (p: Product) => ProductVariant | null;
  onSelectVariantOption: (p: Product, opts: { size?: string; color?: string }) => void;
  onAddProductToCompare: (productId: number) => void;
  onRemoveProductFromCompare: (productId: number) => void;
  onClearCompare: () => void;
  onAddToCart: (p: Product, variant?: ProductVariant) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenQuickView: (p: Product) => void;
}

export function ProductCompareModal({
  open,
  onClose,
  compareProducts,
  allProducts,
  settings,
  wishlist,
  resolveSelectedVariant,
  onSelectVariantOption,
  onAddProductToCompare,
  onRemoveProductFromCompare,
  onClearCompare,
  onAddToCart,
  onToggleWishlist,
  onOpenQuickView,
}: ProductCompareModalProps) {
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const compareIds = useMemo(
    () => new Set(compareProducts.map((p) => p.id)),
    [compareProducts]
  );

  const candidateProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allProducts
      .filter((p) => !compareIds.has(p.id))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.subType.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [allProducts, compareIds, pickerSearch]);

  // Compute snapshot metrics per compared product using its currently selected variant
  const productSnapshots = useMemo(() => {
    return compareProducts.map((p) => {
      const variants = p.variants || [];
      const selectedVariant = resolveSelectedVariant(p);
      const effectivePrice = selectedVariant
        ? getVariantEffectivePrice(selectedVariant, p)
        : getEffectivePrice(p);
      const basePrice = selectedVariant ? selectedVariant.price : p.price;
      const discountPct =
        selectedVariant && selectedVariant.discountPercent > 0
          ? selectedVariant.discountPercent
          : p.badge === 'عرض' && p.discountPercent > 0
            ? p.discountPercent
            : 0;
      const stock = selectedVariant ? selectedVariant.stock : p.stock;
      const priceRange = getProductPriceRange(p);

      const uniqueColors: Array<{ color: string; colorHex: string }> = [];
      variants.forEach((v) => {
        if (!uniqueColors.some((c) => c.color === v.color)) {
          uniqueColors.push({ color: v.color, colorHex: v.colorHex || '#78716c' });
        }
      });
      if (uniqueColors.length === 0 && p.color) {
        uniqueColors.push({ color: p.color, colorHex: '#78716c' });
      }

      const uniqueSizes = Array.from(
        new Set(variants.length > 0 ? variants.map((v) => v.size) : [p.size])
      ).filter(Boolean);

      return {
        product: p,
        selectedVariant,
        effectivePrice,
        basePrice,
        discountPct,
        stock,
        totalStock: p.stock,
        priceRange,
        uniqueColors,
        uniqueSizes,
        avgRating: p.avgRating ?? 0,
        ratingCount: p.ratingCount ?? 0,
        variantCount: variants.length,
      };
    });
  }, [compareProducts, resolveSelectedVariant]);

  const bestMetrics = useMemo(() => {
    if (productSnapshots.length < 2) {
      return { minPrice: null as number | null, maxRating: null as number | null, maxDiscount: 0 };
    }
    const minPrice = Math.min(...productSnapshots.map((s) => s.effectivePrice));
    const maxPrice = Math.max(...productSnapshots.map((s) => s.effectivePrice));
    const maxRating = Math.max(...productSnapshots.map((s) => s.avgRating));
    const minRating = Math.min(...productSnapshots.map((s) => s.avgRating));
    const maxDiscount = Math.max(...productSnapshots.map((s) => s.discountPct));
    return {
      minPrice: Math.abs(maxPrice - minPrice) > 0.01 ? minPrice : null,
      maxRating: maxRating > 0 && Math.abs(maxRating - minRating) > 0.05 ? maxRating : null,
      maxDiscount: maxDiscount > 0 ? maxDiscount : 0,
    };
  }, [productSnapshots]);

  // Row equality helper for "عرض الاختلافات فقط"
  const rowHasDifference = (values: Array<string | number>) => {
    if (values.length <= 1) return true;
    return new Set(values.map((v) => String(v))).size > 1;
  };

  if (!open) return null;

  const colCount = productSnapshots.length;
  const canAddMore = colCount < 4;

  const showCategoryRow =
    !differencesOnly ||
    rowHasDifference(productSnapshots.map((s) => `${s.product.category}::${s.product.subType}`));
  const showPriceRow =
    !differencesOnly || rowHasDifference(productSnapshots.map((s) => s.effectivePrice.toFixed(2)));
  const showDiscountRow =
    !differencesOnly || rowHasDifference(productSnapshots.map((s) => s.discountPct));
  const showRatingRow =
    !differencesOnly ||
    rowHasDifference(productSnapshots.map((s) => `${s.avgRating.toFixed(1)}-${s.ratingCount}`));
  const showStockRow =
    !differencesOnly ||
    rowHasDifference(productSnapshots.map((s) => `${s.stock > 0 ? 'in' : 'out'}-${s.totalStock}`));
  const showColorsRow =
    !differencesOnly ||
    rowHasDifference(
      productSnapshots.map((s) => s.uniqueColors.map((c) => c.color).sort().join(','))
    );
  const showSizesRow =
    !differencesOnly ||
    rowHasDifference(productSnapshots.map((s) => [...s.uniqueSizes].sort().join(',')));
  const showBadgeRow =
    !differencesOnly || rowHasDifference(productSnapshots.map((s) => s.product.badge || 'اعتيادي'));
  const showVariantsCountRow =
    !differencesOnly || rowHasDifference(productSnapshots.map((s) => s.variantCount));

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="مقارنة المنتجات"
    >
      <div className="bg-white rounded-2xl max-w-6xl w-full border border-stone-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-stone-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-950">مقارنة المنتجات جنباً إلى جنب</h2>
              <p className="text-xs text-stone-500 tabular-nums">
                تم اختيار {colCount} من 4 منتجات · يمكنك تغيير اللون والمقاس مباشرة لمقارنة السعر والتوفر
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {colCount >= 2 && (
              <button
                type="button"
                onClick={() => setDifferencesOnly((prev) => !prev)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  differencesOnly
                    ? 'bg-stone-900 border-stone-900 text-white'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:border-stone-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {differencesOnly ? 'إظهار كل المواصفات' : 'عرض الاختلافات فقط'}
              </button>
            )}

            {canAddMore && candidateProducts.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPickerOpen((prev) => !prev)}
                  className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  أضف منتجاً للمقارنة
                </button>

                {pickerOpen && (
                  <div className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-white rounded-xl border border-stone-200 shadow-2xl z-30 overflow-hidden">
                    <div className="p-2.5 border-b border-stone-100 bg-stone-50">
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="ابحث بالاسم أو التصنيف أو الكود..."
                        className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-stone-900"
                        autoFocus
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
                      {candidateProducts.length === 0 ? (
                        <p className="p-4 text-center text-xs text-stone-400">
                          لا توجد منتجات مطابقة متبقية
                        </p>
                      ) : (
                        candidateProducts.map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => {
                              onAddProductToCompare(cand.id);
                              if (colCount + 1 >= 4) setPickerOpen(false);
                            }}
                            className="w-full p-2.5 flex items-center gap-2.5 hover:bg-stone-50 text-right transition cursor-pointer"
                          >
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                              <ProductImage src={cand.imageUrl} alt={cand.name} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-stone-900 truncate">{cand.name}</p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {cand.category} · {cand.subType}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums text-xs font-extrabold text-rose-700 shrink-0">
                              {getEffectivePrice(cand).toFixed(2)} {settings.currency}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {colCount > 0 && (
              <button
                type="button"
                onClick={onClearCompare}
                className="px-3 py-2 rounded-lg border border-stone-200 hover:border-rose-300 hover:text-rose-700 text-stone-600 text-xs font-bold transition flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                مسح الكل
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المقارنة"
              className="p-2 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Comparison Content */}
        <div className="flex-1 overflow-auto bg-[#F8F7F5]">
          {colCount === 0 ? (
            <div className="py-16 px-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-stone-100 border border-stone-200 mx-auto flex items-center justify-center text-stone-400">
                <Scale className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-stone-900">قائمة المقارنة فارغة</h3>
                <p className="text-xs text-stone-500 max-w-md mx-auto">
                  اختر منتجين إلى 4 منتجات من المتجر أو من الزر أعلاه لمقارنة الأسعار والخصومات والمقاسات والألوان والتقييمات.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer"
              >
                العودة لتصفح المنتجات
              </button>
            </div>
          ) : (
            <div className="p-4 sm:p-5">
              {colCount === 1 && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span className="font-bold">
                    تمت إضافة منتج واحد فقط — أضف منتجاً ثانياً من القائمة السريعة لتظهر الفروقات والمزايا الأفضل تلقائياً.
                  </span>
                  {candidateProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onAddProductToCompare(candidateProducts[0].id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      + قارن مع {candidateProducts[0].name}
                    </button>
                  )}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-stone-200 overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-right">
                  <thead>
                    <tr className="border-b border-stone-200 align-top">
                      <th className="w-44 min-w-[160px] p-4 bg-stone-50/90 text-xs font-extrabold text-stone-700 align-middle border-l border-stone-200">
                        <div className="space-y-1">
                          <p className="text-stone-950">المنتجات المختارة</p>
                          <p className="text-[11px] font-normal text-stone-500">
                            قارن المواصفات واختر الأنسب
                          </p>
                        </div>
                      </th>

                      {productSnapshots.map((snap) => {
                        const p = snap.product;
                        const isFav = wishlist.includes(p.id);
                        const isBestPrice =
                          bestMetrics.minPrice !== null &&
                          Math.abs(snap.effectivePrice - bestMetrics.minPrice) < 0.01;
                        return (
                          <th
                            key={p.id}
                            className="p-4 min-w-[210px] w-1/4 border-l border-stone-100 last:border-l-0 font-normal align-top"
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-mono text-stone-400">
                                  {snap.selectedVariant?.sku || p.code}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onRemoveProductFromCompare(p.id)}
                                  aria-label={`إزالة ${p.name} من المقارنة`}
                                  className="p-1 rounded-md text-stone-400 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-stone-100 border border-stone-200 relative group">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenQuickView(p);
                                  }}
                                  className="w-full h-full block cursor-pointer"
                                >
                                  <ProductImage
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                  />
                                </button>
                                {isBestPrice && (
                                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold">
                                    الأقل سعراً
                                  </span>
                                )}
                              </div>

                              <div className="space-y-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenQuickView(p);
                                  }}
                                  className="text-sm font-extrabold text-stone-950 hover:text-rose-700 text-right line-clamp-2 transition cursor-pointer"
                                >
                                  {p.name}
                                </button>
                                <p className="text-[11px] text-stone-500">
                                  {p.category} · {p.subType}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  disabled={snap.stock <= 0}
                                  onClick={() => onAddToCart(p, snap.selectedVariant || undefined)}
                                  className="flex-1 py-2 px-3 rounded-lg bg-stone-900 hover:bg-rose-700 disabled:bg-stone-200 disabled:text-stone-400 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" />
                                  {snap.stock > 0 ? 'أضف للسلة' : 'نفد الخيار'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onToggleWishlist(p.id)}
                                  aria-label="إضافة للمفضلة"
                                  className={`p-2 rounded-lg border transition cursor-pointer ${
                                    isFav
                                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                                      : 'border-stone-200 bg-white text-stone-500 hover:text-rose-700'
                                  }`}
                                >
                                  <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenQuickView(p);
                                  }}
                                  aria-label="عرض التفاصيل"
                                  className="p-2 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-950 transition cursor-pointer"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </th>
                        );
                      })}

                      {canAddMore && candidateProducts.length > 0 && (
                        <th className="p-4 min-w-[180px] border-l border-stone-100 font-normal align-middle text-center bg-stone-50/40">
                          <button
                            type="button"
                            onClick={() => setPickerOpen(true)}
                            className="w-full py-10 px-4 rounded-xl border-2 border-dashed border-stone-200 hover:border-rose-400 hover:bg-rose-50/40 text-stone-500 hover:text-rose-700 transition flex flex-col items-center justify-center gap-2 cursor-pointer"
                          >
                            <Plus className="w-6 h-6" />
                            <span className="text-xs font-bold">إضافة منتج للمقارنة</span>
                          </button>
                        </th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-stone-100 text-xs">
                    {/* Row: Effective Price */}
                    {showPriceRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          السعر الحالي للخيار
                        </td>
                        {productSnapshots.map((snap) => {
                          const isBest =
                            bestMetrics.minPrice !== null &&
                            Math.abs(snap.effectivePrice - bestMetrics.minPrice) < 0.01;
                          return (
                            <td
                              key={`price-${snap.product.id}`}
                              className={`p-3.5 border-l border-stone-100 ${
                                isBest ? 'bg-emerald-50/40' : ''
                              }`}
                            >
                              <div className="flex flex-col items-start leading-tight">
                                <span className="font-mono tabular-nums text-base font-extrabold text-stone-950 whitespace-nowrap">
                                  {snap.effectivePrice.toFixed(2)} {settings.currency}
                                </span>
                                {snap.effectivePrice < snap.basePrice && (
                                  <span className="font-mono tabular-nums text-xs text-stone-400 line-through whitespace-nowrap mt-0.5">
                                    {snap.basePrice.toFixed(2)} {settings.currency}
                                  </span>
                                )}
                              </div>
                              {snap.priceRange.hasMultiplePrices && (
                                <p className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                                  النطاق: {snap.priceRange.minPrice.toFixed(0)} -{' '}
                                  {snap.priceRange.maxPrice.toFixed(0)} {settings.currency}
                                </p>
                              )}
                              {isBest && (
                                <p className="text-[11px] font-bold text-emerald-700 mt-1 flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" />
                                  الأفضل توفيراً في هذه المقارنة
                                </p>
                              )}
                            </td>
                          );
                        })}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Discount */}
                    {showDiscountRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          الخصم والعرض
                        </td>
                        {productSnapshots.map((snap) => {
                          const isTopDiscount =
                            bestMetrics.maxDiscount > 0 &&
                            snap.discountPct === bestMetrics.maxDiscount &&
                            colCount >= 2;
                          return (
                            <td
                              key={`disc-${snap.product.id}`}
                              className={`p-3.5 border-l border-stone-100 ${
                                isTopDiscount ? 'bg-rose-50/40' : ''
                              }`}
                            >
                              {snap.discountPct > 0 ? (
                                <div className="space-y-0.5">
                                  <span className="font-mono tabular-nums font-extrabold text-rose-700">
                                    خصم {snap.discountPct}%
                                  </span>
                                  {isTopDiscount && (
                                    <p className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                                      <Tag className="w-3 h-3" />
                                      أعلى نسبة خصم
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-stone-400">سعر قياسي (بدون خصم)</span>
                              )}
                            </td>
                          );
                        })}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Customer Rating */}
                    {showRatingRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          تقييم العملاء
                        </td>
                        {productSnapshots.map((snap) => {
                          const isBestRating =
                            bestMetrics.maxRating !== null &&
                            Math.abs(snap.avgRating - bestMetrics.maxRating) < 0.05;
                          return (
                            <td
                              key={`rate-${snap.product.id}`}
                              className={`p-3.5 border-l border-stone-100 ${
                                isBestRating ? 'bg-amber-50/50' : ''
                              }`}
                            >
                              {snap.ratingCount > 0 ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 tabular-nums">
                                    <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                                    <span className="font-mono font-extrabold text-stone-950">
                                      {snap.avgRating.toFixed(1)} / 5
                                    </span>
                                    <span className="text-stone-500">({snap.ratingCount} تقييم)</span>
                                  </div>
                                  {isBestRating && (
                                    <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                                      <Award className="w-3.5 h-3.5" />
                                      الأعلى تقييماً
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-stone-400">لا توجد تقييمات بعد</span>
                              )}
                            </td>
                          );
                        })}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Category & SubType */}
                    {showCategoryRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          القسم والتصنيف
                        </td>
                        {productSnapshots.map((snap) => (
                          <td
                            key={`cat-${snap.product.id}`}
                            className="p-3.5 border-l border-stone-100 text-stone-800 font-semibold"
                          >
                            {snap.product.category} · {snap.product.subType}
                          </td>
                        ))}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Stock & Availability */}
                    {showStockRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          التوفر في المخزون
                        </td>
                        {productSnapshots.map((snap) => (
                          <td
                            key={`stock-${snap.product.id}`}
                            className="p-3.5 border-l border-stone-100 tabular-nums"
                          >
                            {snap.stock > 0 ? (
                              <div className="space-y-0.5">
                                <span className="font-bold text-emerald-700">
                                  متوفر للطلب ({snap.stock} قطعة للخيار)
                                </span>
                                {snap.variantCount > 0 && (
                                  <p className="text-[11px] text-stone-500">
                                    إجمالي مخزون المنتج: {snap.totalStock} قطعة
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="font-bold text-rose-600">
                                نفدت كمية هذا المقاس/اللون
                              </span>
                            )}
                          </td>
                        ))}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Interactive Colors Comparison */}
                    {showColorsRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          الألوان المتوفرة
                        </td>
                        {productSnapshots.map((snap) => {
                          const selectedColor =
                            snap.selectedVariant?.color || snap.product.color;
                          return (
                            <td
                              key={`col-${snap.product.id}`}
                              className="p-3.5 border-l border-stone-100"
                            >
                              <div className="flex flex-wrap gap-1.5">
                                {snap.uniqueColors.map((c) => {
                                  const isSel = selectedColor === c.color;
                                  return (
                                    <button
                                      key={c.color}
                                      type="button"
                                      onClick={() =>
                                        onSelectVariantOption(snap.product, { color: c.color })
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                                        isSel
                                          ? 'border-stone-900 bg-stone-900 text-white'
                                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-500'
                                      }`}
                                    >
                                      <span
                                        className="w-3 h-3 rounded-full border border-stone-300 shrink-0"
                                        style={{ backgroundColor: c.colorHex }}
                                      />
                                      {c.color}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Interactive Sizes Comparison */}
                    {showSizesRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          المقاسات المتاحة
                        </td>
                        {productSnapshots.map((snap) => {
                          const selectedSize = snap.selectedVariant?.size || snap.product.size;
                          const variants = snap.product.variants || [];
                          return (
                            <td
                              key={`sz-${snap.product.id}`}
                              className="p-3.5 border-l border-stone-100"
                            >
                              <div className="flex flex-wrap gap-1">
                                {snap.uniqueSizes.map((sz) => {
                                  const isSel = selectedSize === sz;
                                  const hasStock =
                                    variants.length === 0
                                      ? snap.product.stock > 0
                                      : variants.some((v) => v.size === sz && v.stock > 0);
                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      onClick={() =>
                                        onSelectVariantOption(snap.product, { size: sz })
                                      }
                                      className={`px-2 py-1 rounded border text-[11px] font-mono font-bold transition cursor-pointer ${
                                        isSel
                                          ? 'border-rose-700 bg-rose-700 text-white'
                                          : hasStock
                                            ? 'border-stone-200 bg-stone-50 text-stone-800 hover:border-stone-900'
                                            : 'border-stone-100 bg-stone-50 text-stone-300 line-through'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Badge / Collection Tag */}
                    {showBadgeRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          تصنيف التشكيلة
                        </td>
                        {productSnapshots.map((snap) => (
                          <td
                            key={`badge-${snap.product.id}`}
                            className="p-3.5 border-l border-stone-100 font-semibold text-stone-700"
                          >
                            {snap.product.badge === 'جديد'
                              ? 'إصدار جديد 2026'
                              : snap.product.badge === 'عرض'
                                ? 'مشمول بعروض التخفيض'
                                : 'تشكيلة مودانا الدائمة'}
                          </td>
                        ))}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}

                    {/* Row: Variant Combinations */}
                    {showVariantsCountRow && (
                      <tr className="hover:bg-stone-50/60">
                        <td className="p-3.5 bg-stone-50/90 font-bold text-stone-700 border-l border-stone-200">
                          تنوع الخيارات
                        </td>
                        {productSnapshots.map((snap) => (
                          <td
                            key={`vc-${snap.product.id}`}
                            className="p-3.5 border-l border-stone-100 tabular-nums text-stone-700"
                          >
                            {snap.variantCount > 0
                              ? `${snap.variantCount} تركيبة (مقاس × لون)`
                              : 'خيار قياسي واحد'}
                          </td>
                        ))}
                        {canAddMore && candidateProducts.length > 0 && <td />}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
