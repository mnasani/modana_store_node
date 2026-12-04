import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, Sparkles, Type } from 'lucide-react';
import { StoreSettings, getResolvedSectionRoutes } from '../../types';
import { apiRequest } from '../../lib/api';

interface HeroContentEditorProps {
  settings: StoreSettings;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const DEFAULT_HERO = {
  heroKicker: 'تشكيلة 2026 · نسائي · رجالي · أطفال',
  heroTitle: 'أناقة معاصرة بتفاصيل مختارة لكل مناسبة',
  heroSubtitle:
    'اكتشف أحدث تشكيلات الأزياء النسائية والرجالية وملابس الأطفال والأحذية والإكسسوارات من متجر مودانا مع توصيل سريع والدفع عند الاستلام.',
  heroPrimaryText: 'تسوق التشكيلة النسائية',
  heroPrimaryTarget: 'women',
  heroSecondaryText: 'قسم الرجالي',
  heroSecondaryTarget: 'men',
  heroTertiaryText: 'عرض التخفيضات ←',
  heroTertiaryTarget: 'offers',
};

export function HeroContentEditor({
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: HeroContentEditorProps) {
  const [heroKicker, setHeroKicker] = useState(settings.heroKicker ?? DEFAULT_HERO.heroKicker);
  const [heroTitle, setHeroTitle] = useState(settings.heroTitle ?? DEFAULT_HERO.heroTitle);
  const [heroSubtitle, setHeroSubtitle] = useState(
    settings.heroSubtitle ?? DEFAULT_HERO.heroSubtitle
  );
  const [heroPrimaryText, setHeroPrimaryText] = useState(
    settings.heroPrimaryText ?? DEFAULT_HERO.heroPrimaryText
  );
  const [heroPrimaryTarget, setHeroPrimaryTarget] = useState(
    settings.heroPrimaryTarget || DEFAULT_HERO.heroPrimaryTarget
  );
  const [heroSecondaryText, setHeroSecondaryText] = useState(
    settings.heroSecondaryText ?? DEFAULT_HERO.heroSecondaryText
  );
  const [heroSecondaryTarget, setHeroSecondaryTarget] = useState(
    settings.heroSecondaryTarget || DEFAULT_HERO.heroSecondaryTarget
  );
  const [heroTertiaryText, setHeroTertiaryText] = useState(
    settings.heroTertiaryText ?? DEFAULT_HERO.heroTertiaryText
  );
  const [heroTertiaryTarget, setHeroTertiaryTarget] = useState(
    settings.heroTertiaryTarget || DEFAULT_HERO.heroTertiaryTarget
  );
  const [saving, setSaving] = useState(false);

  const sectionRoutes = useMemo(() => getResolvedSectionRoutes(settings), [settings]);

  useEffect(() => {
    setHeroKicker(settings.heroKicker ?? DEFAULT_HERO.heroKicker);
    setHeroTitle(settings.heroTitle ?? DEFAULT_HERO.heroTitle);
    setHeroSubtitle(settings.heroSubtitle ?? DEFAULT_HERO.heroSubtitle);
    setHeroPrimaryText(settings.heroPrimaryText ?? DEFAULT_HERO.heroPrimaryText);
    setHeroPrimaryTarget(settings.heroPrimaryTarget || DEFAULT_HERO.heroPrimaryTarget);
    setHeroSecondaryText(settings.heroSecondaryText ?? DEFAULT_HERO.heroSecondaryText);
    setHeroSecondaryTarget(settings.heroSecondaryTarget || DEFAULT_HERO.heroSecondaryTarget);
    setHeroTertiaryText(settings.heroTertiaryText ?? DEFAULT_HERO.heroTertiaryText);
    setHeroTertiaryTarget(settings.heroTertiaryTarget || DEFAULT_HERO.heroTertiaryTarget);
  }, [
    settings.heroKicker,
    settings.heroTitle,
    settings.heroSubtitle,
    settings.heroPrimaryText,
    settings.heroPrimaryTarget,
    settings.heroSecondaryText,
    settings.heroSecondaryTarget,
    settings.heroTertiaryText,
    settings.heroTertiaryTarget,
  ]);

  const handleResetDefaults = () => {
    setHeroKicker(DEFAULT_HERO.heroKicker);
    setHeroTitle(DEFAULT_HERO.heroTitle);
    setHeroSubtitle(DEFAULT_HERO.heroSubtitle);
    setHeroPrimaryText(DEFAULT_HERO.heroPrimaryText);
    setHeroPrimaryTarget(DEFAULT_HERO.heroPrimaryTarget);
    setHeroSecondaryText(DEFAULT_HERO.heroSecondaryText);
    setHeroSecondaryTarget(DEFAULT_HERO.heroSecondaryTarget);
    setHeroTertiaryText(DEFAULT_HERO.heroTertiaryText);
    setHeroTertiaryTarget(DEFAULT_HERO.heroTertiaryTarget);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (heroTitle.trim().length < 2) {
      onNotify('يرجى إدخال العنوان الرئيسي لمنطقة الترحيب (حرفان على الأقل)', 'error');
      return;
    }
    setSaving(true);
    try {
      const token = await getToken();
      await apiRequest('/api/admin/hero-content', {
        method: 'PATCH',
        token,
        body: {
          heroKicker: heroKicker.trim(),
          heroTitle: heroTitle.trim(),
          heroSubtitle: heroSubtitle.trim(),
          heroPrimaryText: heroPrimaryText.trim(),
          heroPrimaryTarget,
          heroSecondaryText: heroSecondaryText.trim(),
          heroSecondaryTarget,
          heroTertiaryText: heroTertiaryText.trim(),
          heroTertiaryTarget,
        },
      });
      onDataChanged();
      onNotify('تم تحديث نصوص وأزرار منطقة الترحيب الرئيسية في المتجر بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر حفظ محتوى منطقة الترحيب الرئيسية',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
      <div className="border-b border-slate-100 pb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Type className="w-4 h-4 text-rose-700" />
            تحرير منطقة الترحيب الرئيسية والأزرار في الواجهة (Hero)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تعديل الشريط التعريفي العلوي، العنوان الكبير، الوصف، وأزرار التوجيه السريع التي تظهر في صدر الصفحة الرئيسية بجانب السلايدر
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>استعادة النص الافتراضي</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Inputs */}
        <form onSubmit={handleSave} className="xl:col-span-7 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              النص العلوي المختصر (فوق العنوان الرئيسي)
            </label>
            <input
              type="text"
              maxLength={120}
              value={heroKicker}
              onChange={(e) => setHeroKicker(e.target.value)}
              placeholder="مثال: تشكيلة 2026 · نسائي · رجالي · أطفال"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              اتركه فارغاً إذا كنت لا ترغب بإظهار سطر علوي فوق العنوان.
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              العنوان الرئيسي الكبير *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={160}
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              placeholder="مثال: أناقة معاصرة بتفاصيل مختارة لكل مناسبة"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              النص التوضيحي أسفل العنوان
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              placeholder="وصف مختصر للتشكيلة ومزايا الطلب والتوصيل..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg leading-relaxed focus:outline-none focus:border-slate-900"
            />
          </div>

          {/* 3 CTA Controls */}
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
            <p className="font-extrabold text-slate-900">أزرار الإجراءات والتوجيه السريع</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  نص الزر الأول (الأحمر الرئيسي)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={heroPrimaryText}
                  onChange={(e) => setHeroPrimaryText(e.target.value)}
                  placeholder="تسوق التشكيلة النسائية"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">وجهة الزر الأول</label>
                <select
                  value={heroPrimaryTarget}
                  onChange={(e) => setHeroPrimaryTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-semibold focus:outline-none focus:border-slate-900"
                >
                  {sectionRoutes.map((r) => (
                    <option key={`p-${r.slug}`} value={r.slug}>
                      {r.label} ({r.path})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  نص الزر الثاني (الإطار الأبيض)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={heroSecondaryText}
                  onChange={(e) => setHeroSecondaryText(e.target.value)}
                  placeholder="قسم الرجالي (أو اتركه فارغاً لإخفائه)"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">وجهة الزر الثاني</label>
                <select
                  value={heroSecondaryTarget}
                  onChange={(e) => setHeroSecondaryTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-semibold focus:outline-none focus:border-slate-900"
                >
                  {sectionRoutes.map((r) => (
                    <option key={`s-${r.slug}`} value={r.slug}>
                      {r.label} ({r.path})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  نص الرابط الثالث الإضافي
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={heroTertiaryText}
                  onChange={(e) => setHeroTertiaryText(e.target.value)}
                  placeholder="عرض التخفيضات ← (أو اتركه فارغاً لإخفائه)"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">وجهة الرابط الثالث</label>
                <select
                  value={heroTertiaryTarget}
                  onChange={(e) => setHeroTertiaryTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-semibold focus:outline-none focus:border-slate-900"
                >
                  {sectionRoutes.map((r) => (
                    <option key={`t-${r.slug}`} value={r.slug}>
                      {r.label} ({r.path})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ ونشر التعديلات في الواجهة'}</span>
          </button>
        </form>

        {/* Live Visual Preview */}
        <div className="xl:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-700" />
              معاينة مباشرة لشكل المنطقة في المتجر
            </span>
            <span className="text-[11px] text-slate-400">مباشر أثناء الكتابة</span>
          </div>

          <div className="p-6 rounded-2xl border border-stone-200 bg-white shadow-xs space-y-4">
            {heroKicker.trim() && (
              <p className="text-xs font-bold tracking-wide text-rose-700">{heroKicker}</p>
            )}
            <h3
              className="text-2xl sm:text-3xl font-extrabold text-stone-950 leading-[1.25]"
              style={{ textWrap: 'balance' }}
            >
              {heroTitle.trim() || 'العنوان الرئيسي للمتجر'}
            </h3>
            {heroSubtitle.trim() && (
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{heroSubtitle}</p>
            )}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {heroPrimaryText.trim() && (
                <span className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold whitespace-nowrap">
                  {heroPrimaryText}
                </span>
              )}
              {heroSecondaryText.trim() && (
                <span className="px-4 py-2 rounded-lg border border-stone-300 text-stone-900 text-xs font-bold whitespace-nowrap">
                  {heroSecondaryText}
                </span>
              )}
              {heroTertiaryText.trim() && (
                <span className="px-3 py-2 text-xs font-bold text-rose-700 whitespace-nowrap">
                  {heroTertiaryText}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
