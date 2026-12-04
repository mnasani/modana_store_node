import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AD_SLOT_INFO,
  AdLinkType,
  AdSlot,
  HERO_IMAGE,
  Product,
  StoreAd,
  StoreSettings,
  getEffectivePrice,
  getResolvedSectionRoutes,
} from '../../types';
import { ProductImage } from '../ProductImage';
import { apiRequest, uploadProductImageFile } from '../../lib/api';
import { HeroContentEditor } from './HeroContentEditor';

interface StoreAdsViewProps {
  storeAds: StoreAd[];
  products: Product[];
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const AD_IMAGE_PRESETS = [
  {
    label: 'حملة الأزياء المسائية',
    url: '/src/assets/images/ad_hero_spring_collection_1796154716746.jpg',
  },
  {
    label: 'حملة الأحذية والحقائب',
    url: '/src/assets/images/ad_hero_leather_shoes_1796154716942.jpg',
  },
  {
    label: 'حملة عروض الموسم والعائلة',
    url: '/src/assets/images/ad_spotlight_kids_sale_1796154718802.jpg',
  },
  {
    label: 'غلاف البوتيك الافتراضي',
    url: HERO_IMAGE,
  },
];

const SLOTS_ORDER: AdSlot[] = ['hero_slider', 'home_top', 'home_bottom'];

export function StoreAdsView({
  storeAds,
  products,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: StoreAdsViewProps) {
  const [subTab, setSubTab] = useState<AdSlot | 'hero'>('hero_slider');
  const sectionRoutes = useMemo(() => getResolvedSectionRoutes(settings), [settings]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [slot, setSlot] = useState<AdSlot>('hero_slider');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [imageUrl, setImageUrl] = useState(AD_IMAGE_PRESETS[0].url);
  const [ctaText, setCtaText] = useState('تسوق العرض الآن');
  const [linkType, setLinkType] = useState<AdLinkType>('section');
  const [targetProductId, setTargetProductId] = useState<number>(products[0]?.id || 0);
  const [targetSection, setTargetSection] = useState<string>('offers');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [active, setActive] = useState<boolean>(true);

  const openCreateForSlot = (targetSlot: AdSlot) => {
    const existingInSlot = storeAds.filter((a) => a.slot === targetSlot);
    setEditingId(null);
    setSlot(targetSlot);
    setTitle('');
    setSubtitle('');
    setBadgeText(targetSlot === 'hero_slider' ? 'تشكيلة مختارة' : 'عرض حصري');
    setImageUrl(
      targetSlot === 'hero_slider'
        ? AD_IMAGE_PRESETS[0].url
        : targetSlot === 'home_top'
          ? AD_IMAGE_PRESETS[2].url
          : AD_IMAGE_PRESETS[1].url
    );
    setCtaText('تسوق الآن');
    setLinkType('section');
    setTargetProductId(products[0]?.id || 0);
    setTargetSection('offers');
    setSortOrder(existingInSlot.length + 1);
    setActive(true);
    setModalOpen(true);
  };

  const openEditAd = (ad: StoreAd) => {
    setEditingId(ad.id);
    setSlot((['hero_slider', 'home_top', 'home_bottom'].includes(ad.slot)
      ? ad.slot
      : 'hero_slider') as AdSlot);
    setTitle(ad.title);
    setSubtitle(ad.subtitle || '');
    setBadgeText(ad.badgeText || '');
    setImageUrl(ad.imageUrl);
    setCtaText(ad.ctaText || 'تسوق الآن');
    setLinkType((['product', 'section', 'none'].includes(ad.linkType)
      ? ad.linkType
      : 'section') as AdLinkType);
    setTargetProductId(ad.targetProductId || products[0]?.id || 0);
    setTargetSection(ad.targetSection || 'offers');
    setSortOrder(ad.sortOrder || 1);
    setActive(Boolean(ad.active));
    setModalOpen(true);
  };

  const handleUploadAdImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const token = await getToken();
      const res = await uploadProductImageFile(file, token);
      setImageUrl(res.imageUrl);
      onNotify('تم رفع صورة الإعلان المخصصة بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر رفع صورة الإعلان', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify('يرجى إدخال عنوان الإعلان', 'error');
      return;
    }
    if (!imageUrl.trim()) {
      onNotify('يرجى رفع أو اختيار صورة خاصة بالإعلان', 'error');
      return;
    }
    setSaving(true);
    try {
      const token = await getToken();
      const payload = {
        slot,
        title: title.trim(),
        subtitle: subtitle.trim(),
        badgeText: badgeText.trim(),
        imageUrl: imageUrl.trim(),
        ctaText: ctaText.trim() || 'تسوق الآن',
        linkType,
        targetProductId: linkType === 'product' && targetProductId > 0 ? targetProductId : null,
        targetSection: linkType === 'section' ? targetSection : 'offers',
        sortOrder: Number(sortOrder) || 0,
        active,
      };
      if (editingId) {
        await apiRequest(`/api/admin/ads/${editingId}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        onNotify('تم تحديث بيانات الإعلان بنجاح', 'success');
      } else {
        await apiRequest('/api/admin/ads', {
          method: 'POST',
          token,
          body: payload,
        });
        onNotify('تم نشر الإعلان في المنطقة المحددة بنجاح', 'success');
      }
      setModalOpen(false);
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ الإعلان', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ad: StoreAd) => {
    setTogglingId(ad.id);
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/ads/${ad.id}`, {
        method: 'PATCH',
        token,
        body: { active: !ad.active },
      });
      onNotify(
        !ad.active
          ? `تم تفعيل إعلان "${ad.title}" وسيظهر الآن في المتجر`
          : `تم إيقاف إعلان "${ad.title}" — ستختفي المنطقة تلقائياً إذا لم يكن بها إعلانات نشطة أخرى`,
        'success'
      );
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر تغيير حالة الإعلان', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteAd = async (id: number, adTitle: string) => {
    try {
      const token = await getToken();
      await apiRequest(`/api/admin/ads/${id}`, {
        method: 'DELETE',
        token,
      });
      onNotify(`تم حذف الإعلان "${adTitle}"`, 'success');
      onDataChanged();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حذف الإعلان', 'error');
    }
  };

  const activeSlotKey: AdSlot = subTab === 'hero' ? 'hero_slider' : subTab;
  const activeSlotInfo = AD_SLOT_INFO[activeSlotKey];
  const activeSlotAds = storeAds.filter((a) => a.slot === activeSlotKey);
  const activeSlotEnabledCount = activeSlotAds.filter((a) => a.active).length;

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SLOTS_ORDER.map((slotKey) => {
            const info = AD_SLOT_INFO[slotKey];
            const slotAdsCount = storeAds.filter((a) => a.slot === slotKey).length;
            const isSelected = subTab === slotKey;
            return (
              <button
                key={slotKey}
                type="button"
                onClick={() => setSubTab(slotKey)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <LayoutTemplate className="w-3.5 h-3.5" />
                <span>{info.shortLabel}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                    isSelected ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {slotAdsCount}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSubTab('hero')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'hero'
                ? 'bg-rose-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>تحرير واجهة الترحيب (Hero)</span>
          </button>
        </div>

        {subTab !== 'hero' && (
          <button
            type="button"
            onClick={() => openCreateForSlot(activeSlotKey)}
            className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة إعلان في هذا الموضع
          </button>
        )}
      </div>

      {subTab === 'hero' ? (
        <HeroContentEditor
          settings={settings}
          getToken={getToken}
          onDataChanged={onDataChanged}
          onNotify={onNotify}
        />
      ) : (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">{activeSlotInfo.label}</h3>
                <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded">
                  {activeSlotInfo.recommendedSize}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    activeSlotEnabledCount > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {activeSlotEnabledCount > 0
                    ? activeSlotKey === 'hero_slider'
                      ? `ظاهر (${activeSlotEnabledCount} شرائح)`
                      : `ظاهر (${activeSlotEnabledCount} نشط)`
                    : activeSlotKey === 'hero_slider'
                      ? 'الغلاف الافتراضي'
                      : 'مخفي بالمتجر'}
                </span>
              </div>
              <p className="text-xs text-slate-500">{activeSlotInfo.description}</p>
            </div>
            <button
              type="button"
              onClick={() => openCreateForSlot(activeSlotKey)}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة إعلان هنا
            </button>
          </div>

          {activeSlotAds.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 space-y-2">
              <ImageIcon className="w-8 h-8 mx-auto opacity-40" />
              <p>لم يتم إضافة إعلانات في هذه المنطقة بعد.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeSlotAds.map((ad) => {
                const linkedProduct =
                  ad.linkType === 'product' && ad.targetProductId
                    ? products.find((p) => p.id === ad.targetProductId)
                    : null;
                const linkedSection =
                  ad.linkType === 'section'
                    ? sectionRoutes.find((r) => r.slug === ad.targetSection)
                    : null;

                return (
                  <div
                    key={ad.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                      ad.active ? 'bg-white' : 'bg-slate-50/70 opacity-75'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <div className="w-36 aspect-video rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 relative">
                        <ProductImage src={ad.imageUrl} alt={ad.title} />
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-white font-mono text-[10px]">
                          #{ad.sortOrder}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-extrabold text-slate-900 truncate">
                            {ad.title}
                          </h4>
                          {ad.badgeText && (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                              {ad.badgeText}
                            </span>
                          )}
                        </div>
                        {ad.subtitle && (
                          <p className="text-xs text-slate-500 line-clamp-1">{ad.subtitle}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Link2 className="w-3.5 h-3.5 text-slate-400" />
                            {ad.linkType === 'product' && linkedProduct ? (
                              <span>
                                مرتبط بالمنتج:{' '}
                                <strong className="text-slate-900">
                                  {linkedProduct.name} ({linkedProduct.code})
                                </strong>{' '}
                                — {getEffectivePrice(linkedProduct).toFixed(2)}{' '}
                                {settings.currency}
                              </span>
                            ) : ad.linkType === 'section' && linkedSection ? (
                              <span>
                                مرتبط بقسم:{' '}
                                <strong className="text-slate-900">{linkedSection.label}</strong>
                              </span>
                            ) : (
                              <span>عرض ترويجي بدون رابط</span>
                            )}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            زر الإجراء: <strong>{ad.ctaText}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={togglingId === ad.id}
                        onClick={() => handleToggleActive(ad)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                          ad.active
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-slate-200/80 border border-slate-300 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {ad.active ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            ظاهر
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            مخفي
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditAd(ad)}
                        className="p-2 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-700 cursor-pointer"
                        title="تعديل الإعلان"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAd(ad.id, ad.title)}
                        className="p-2 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-rose-600 cursor-pointer"
                        title="حذف الإعلان"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Ad Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-rose-700" />
                {editingId ? 'تعديل الإعلان والصورة الترويجية' : 'إعداد إعلان جديد بصورة خاصة'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Slot Picker */}
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">موضع الإعلان في الواجهة الرئيسية</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SLOTS_ORDER.map((slotKey) => {
                    const info = AD_SLOT_INFO[slotKey];
                    const selected = slot === slotKey;
                    return (
                      <button
                        key={slotKey}
                        type="button"
                        onClick={() => setSlot(slotKey)}
                        className={`p-2.5 rounded-xl border text-right transition cursor-pointer ${
                          selected
                            ? 'border-rose-700 bg-rose-50/70 text-rose-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <p className="font-extrabold">{info.shortLabel}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{info.recommendedSize}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dedicated Ad Image Upload (Independent from Product Image!) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900">صورة الإعلان الخاصة (مستقلة عن صورة المنتج)</p>
                    <p className="text-[11px] text-slate-500">
                      ارفع تصميماً إعلانياً أو صورة دعائية مخصصة لهذا الإعلان لتظهر في الموضع المحدد.
                    </p>
                  </div>
                  <label className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'جارٍ الرفع...' : 'رفع صورة من الجهاز'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleUploadAdImage}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-5 aspect-video rounded-lg overflow-hidden border border-slate-200 bg-white">
                    <ProductImage src={imageUrl} alt={title || 'معاينة الإعلان'} />
                  </div>
                  <div className="sm:col-span-7 space-y-2">
                    <input
                      type="text"
                      required
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="/uploads/... أو رابط صورة"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono text-[11px] focus:outline-none focus:border-slate-900"
                      dir="ltr"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {AD_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setImageUrl(preset.url)}
                          className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                            imageUrl === preset.url
                              ? 'border-rose-700 bg-rose-50 text-rose-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Copy & Callout */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">العنوان الرئيسي للإعلان *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: تشكيلة الأحذية الجديدة بخصم 25%"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نص لافت قصير (اختياري)</label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="وصل حديثاً / خصم 30%"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">النص التوضيحي أو تفاصيل العرض</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="وصف مختصر يظهر مع الإعلان لجذب الانتباه..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              {/* Target Link & CTA */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">توجيه العميل عند النقر</label>
                    <select
                      value={linkType}
                      onChange={(e) => setLinkType(e.target.value as AdLinkType)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      <option value="product">فتح منتج معين (عرض أو منتج جديد)</option>
                      <option value="section">الانتقال إلى قسم محدد في المتجر</option>
                      <option value="none">بدون رابط (بانر للعرض فقط)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">نص زر الإجراء (CTA)</label>
                    <input
                      type="text"
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      disabled={linkType === 'none'}
                      placeholder="تسوق الآن"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 disabled:opacity-50"
                    />
                  </div>
                </div>

                {linkType === 'product' && (
                  <div className="space-y-1.5">
                    <label className="block font-bold text-slate-700">اختر المنتج المستهدف</label>
                    <select
                      value={targetProductId}
                      onChange={(e) => {
                        const pid = Number(e.target.value);
                        setTargetProductId(pid);
                        const prod = products.find((p) => p.id === pid);
                        if (prod && !title.trim()) {
                          setTitle(prod.name);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.code}) — {getEffectivePrice(p).toFixed(2)} {settings.currency}
                          {p.discountPercent > 0 ? ` (خصم ${p.discountPercent}%)` : ''}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500">
                      ملاحظة: يتم عرض صورة الإعلان المخصصة أعلاه وليس صورة المنتج الافتراضية، وعند الضغط تفتح صفحة المنتج المختار.
                    </p>
                  </div>
                )}

                {linkType === 'section' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">القسم المستهدف</label>
                    <select
                      value={targetSection}
                      onChange={(e) => setTargetSection(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      {sectionRoutes.filter((r) => r.slug !== 'home').map((r) => (
                        <option key={r.slug} value={r.slug}>
                          {r.label} ({r.path})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Order & Active Status */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 accent-rose-700 rounded cursor-pointer"
                  />
                  <span>تفعيل الإعلان وإظهاره في المتجر الآن</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-600">ترتيب العرض:</span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Math.max(0, Number(e.target.value) || 0))}
                    className="w-20 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-center font-bold"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="px-5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:bg-slate-300 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'جارٍ الحفظ...' : editingId ? 'حفظ التعديلات' : 'نشر الإعلان'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
