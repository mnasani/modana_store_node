import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, Image as ImageIcon, LayoutTemplate, Save, Search, Upload } from 'lucide-react';
import {
  SectionSeoMeta,
  SeoSettings,
  StoreSettings,
  getResolvedSectionRoutes,
} from '../../types';
import { apiRequest, uploadProductImageFile } from '../../lib/api';

interface SeoSettingsViewProps {
  seo: SeoSettings | null;
  settings?: StoreSettings | null;
  getToken: () => Promise<string>;
  onDataChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function SeoSettingsView({
  seo,
  settings,
  getToken,
  onDataChanged,
  onNotify,
}: SeoSettingsViewProps) {
  const [siteTitle, setSiteTitle] = useState(seo?.siteTitle || '');
  const [metaDescription, setMetaDescription] = useState(seo?.metaDescription || '');
  const [metaKeywords, setMetaKeywords] = useState(seo?.metaKeywords || '');
  const [ogImage, setOgImage] = useState(seo?.ogImage || '');
  const [robotsDirective, setRobotsDirective] = useState(seo?.robotsDirective || 'index, follow');
  const [googleVerification, setGoogleVerification] = useState(seo?.googleVerification || '');
  const [sectionMeta, setSectionMeta] = useState<Record<string, SectionSeoMeta>>(
    seo?.sectionMeta || {}
  );
  const [subTab, setSubTab] = useState<'global' | 'sections'>('sections');
  const [selectedSlug, setSelectedSlug] = useState<string>('home');
  const [saving, setSaving] = useState(false);
  const [uploadingSectionImg, setUploadingSectionImg] = useState(false);

  useEffect(() => {
    if (!seo) return;
    setSiteTitle(seo.siteTitle);
    setMetaDescription(seo.metaDescription);
    setMetaKeywords(seo.metaKeywords);
    setOgImage(seo.ogImage);
    setRobotsDirective(seo.robotsDirective);
    setGoogleVerification(seo.googleVerification);
    setSectionMeta(seo.sectionMeta);
  }, [seo]);

  const resolvedRoutes = useMemo(() => getResolvedSectionRoutes(settings), [settings]);

  const activeRoute =
    resolvedRoutes.find((r) => r.slug === selectedSlug) || resolvedRoutes[0];

  const activeMeta: SectionSeoMeta = useMemo(() => {
    const existing = sectionMeta[activeRoute.slug];
    return {
      title: existing?.title || activeRoute.defaultTitle,
      description: existing?.description || activeRoute.defaultDescription,
      keywords: existing?.keywords ?? activeRoute.defaultKeywords,
      h1: existing?.h1 || activeRoute.defaultH1,
      kicker: existing?.kicker || '',
      subtitle: existing?.subtitle || '',
      ogImage: existing?.ogImage || '',
      robots: existing?.robots || '',
      ctaText: existing?.ctaText || '',
      ctaTarget: existing?.ctaTarget || '',
    };
  }, [sectionMeta, activeRoute]);

  const updateSectionField = (field: keyof SectionSeoMeta, value: string) => {
    setSectionMeta((prev) => ({
      ...prev,
      [activeRoute.slug]: {
        ...activeMeta,
        [field]: value,
      },
    }));
  };

  const handleUploadSectionOgImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSectionImg(true);
    try {
      const token = await getToken();
      const res = await uploadProductImageFile(file, token);
      updateSectionField('ogImage', res.imageUrl);
      onNotify('تم رفع صورة هيد القسم بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر رفع الصورة', 'error');
    } finally {
      setUploadingSectionImg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getToken();
      const cleanSectionMeta: Record<string, SectionSeoMeta> = { ...sectionMeta };
      for (const route of resolvedRoutes) {
        const current = cleanSectionMeta[route.slug];
        if (!current) {
          cleanSectionMeta[route.slug] = {
            title: route.defaultTitle,
            description: route.defaultDescription,
            keywords: route.defaultKeywords,
            h1: route.defaultH1,
            kicker: '',
            subtitle: '',
            ogImage: '',
            robots: '',
            ctaText: '',
            ctaTarget: '',
          };
        }
      }

      await apiRequest('/api/admin/seo', {
        method: 'PUT',
        token,
        body: {
          siteTitle,
          metaDescription,
          metaKeywords,
          ogImage,
          robotsDirective,
          googleVerification,
          sectionMeta: cleanSectionMeta,
        },
      });
      onDataChanged();
      onNotify('تم حفظ إعدادات هيد الصفحة وبيانات SEO لجميع الأقسام بنجاح', 'success');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'تعذر حفظ إعدادات SEO', 'error');
    } finally {
      setSaving(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://modana.store';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Indexing & Technical SEO Quick Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-rose-700" />
            التحكم في هيد الصفحة (Head & Header) وأرشفة محركات البحث
          </h3>
          <p className="text-xs text-slate-500">
            تحكم في ترويسة الصفحة الظاهرة (الشريط العلوي، العنوان الرئيسي H1، الوصف، صورة الغلاف، والزر) ووسوم &lt;head&gt; لكل قسم في الموقع.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            معاينة sitemap.xml
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            معاينة robots.txt
          </a>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('sections')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'sections'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutTemplate className="w-4 h-4 text-rose-700" />
          هيد الصفحة وبيانات الأقسام ({resolvedRoutes.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('global')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            subTab === 'global'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Globe className="w-4 h-4 text-slate-800" />
          الإعدادات العامة للموقع (Global SEO)
        </button>
      </div>

      {/* Site-Wide Defaults */}
      {subTab === 'global' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h4 className="text-sm font-extrabold text-slate-900">الإعدادات العامة للموقع (Global SEO)</h4>
            <p className="text-xs text-slate-500">تُستخدم كإعدادات أساسية للموقع وبطاقات المشاركة الاجتماعية</p>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <label className="text-xs font-bold text-slate-700">العنوان الرئيسي للموقع (Site Title)</label>
              <span className="text-[11px] font-mono text-slate-400">{siteTitle.length} / 60</span>
            </div>
            <input
              type="text"
              required
              value={siteTitle}
              onChange={(e) => setSiteTitle(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <label className="text-xs font-bold text-slate-700">الوصف التعريفي (Meta Description)</label>
              <span className="text-[11px] font-mono text-slate-400">{metaDescription.length} / 160</span>
            </div>
            <textarea
              rows={3}
              required
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              الكلمات المفتاحية (Keywords)
            </label>
            <input
              type="text"
              value={metaKeywords}
              onChange={(e) => setMetaKeywords(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                سياسة الأرشفة (Robots)
              </label>
              <select
                value={robotsDirective}
                onChange={(e) => setRobotsDirective(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              >
                <option value="index, follow">index, follow (سماح بالأرشفة)</option>
                <option value="noindex, follow">noindex, follow</option>
                <option value="index, nofollow">index, nofollow</option>
                <option value="noindex, nofollow">noindex, nofollow (إيقاف الأرشفة)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رمز التحقق (Google Search Console)
              </label>
              <input
                type="text"
                dir="ltr"
                value={googleVerification}
                onChange={(e) => setGoogleVerification(e.target.value)}
                placeholder="google-site-verification code"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              صورة المشاركة الاجتماعية (OpenGraph Image URL)
            </label>
            <input
              type="text"
              dir="ltr"
              required
              value={ogImage}
              onChange={(e) => setOgImage(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-left"
            />
          </div>
        </div>
      )}

      {/* Per-Section Page Header & HTML Head Editor */}
      {subTab === 'sections' && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h4 className="text-sm font-extrabold text-slate-900">
              تخصيص هيد الصفحة وبيانات كل قسم (Page Header & HTML &lt;head&gt;)
            </h4>
            <p className="text-xs text-slate-500">
              اختر أي قسم لتعديل الهيد الظاهر أعلى صفحة القسم (العنوان H1، الشريط العلوي، الوصف، صورة الغلاف، وزر الإجراء) مع بيانات محركات البحث الخاصة به
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {resolvedRoutes.map((route) => (
              <button
                key={route.slug}
                type="button"
                onClick={() => setSelectedSlug(route.slug)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  selectedSlug === route.slug
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {route.label}
              </button>
            ))}
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">مسار القسم (URL Route):</span>
            <a
              href={activeRoute.path}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="font-mono font-bold text-rose-700 hover:underline inline-flex items-center gap-1"
            >
              {activeRoute.path}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Visible Page Header Settings */}
            <div className="xl:col-span-6 p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <LayoutTemplate className="w-4 h-4 text-rose-700" />
                بيانات الهيد المرئي في صفحة القسم (Page Header)
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  النص العلوي المختصر (Kicker)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={activeMeta.kicker || ''}
                  onChange={(e) => updateSectionField('kicker', e.target.value)}
                  placeholder="مثال: تشكيلة الموسم · وصل حديثاً"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  العنوان الرئيسي الظاهر في هيد القسم (H1 Heading) *
                </label>
                <input
                  type="text"
                  required
                  value={activeMeta.h1}
                  onChange={(e) => updateSectionField('h1', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الوصف الظاهر أسفل العنوان في هيد القسم
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={activeMeta.subtitle || ''}
                  onChange={(e) => updateSectionField('subtitle', e.target.value)}
                  placeholder="اتركه فارغاً لاستخدام وصف القسم التلقائي..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                    صورة غلاف هيد القسم ومشاركة الرابط (اختياري)
                  </label>
                  <label className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-rose-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    {uploadingSectionImg ? 'جارٍ الرفع...' : 'رفع صورة'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleUploadSectionOgImage}
                      disabled={uploadingSectionImg}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={activeMeta.ogImage || ''}
                  onChange={(e) => updateSectionField('ogImage', e.target.value)}
                  placeholder="/uploads/... أو رابط صورة"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-left"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص زر الإجراء في الهيد (اختياري)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={activeMeta.ctaText || ''}
                    onChange={(e) => updateSectionField('ctaText', e.target.value)}
                    placeholder="مثال: تصفح التخفيضات"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    وجهة زر الإجراء
                  </label>
                  <select
                    value={activeMeta.ctaTarget || ''}
                    onChange={(e) => updateSectionField('ctaTarget', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="">-- بدون تحديد --</option>
                    {resolvedRoutes.map((r) => (
                      <option key={`cta-${r.slug}`} value={r.slug}>
                        {r.label} ({r.path})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* HTML <head> SEO Settings */}
            <div className="xl:col-span-6 p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <Search className="w-4 h-4 text-rose-700" />
                بيانات ترويسة الصفحة البرمجية (&lt;head&gt; & SEO)
              </p>

              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">عنوان المتصفح (&lt;title&gt;)</label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {activeMeta.title.length} / 60
                  </span>
                </div>
                <input
                  type="text"
                  required
                  value={activeMeta.title}
                  onChange={(e) => updateSectionField('title', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    الوصف التعريفي (&lt;meta description&gt;)
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {activeMeta.description.length} / 160
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={activeMeta.description}
                  onChange={(e) => updateSectionField('description', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الكلمات المفتاحية (&lt;meta keywords&gt;)
                </label>
                <input
                  type="text"
                  value={activeMeta.keywords}
                  onChange={(e) => updateSectionField('keywords', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  سياسة الأرشفة الخاصة بالقسم (&lt;meta robots&gt;)
                </label>
                <select
                  value={activeMeta.robots || ''}
                  onChange={(e) => updateSectionField('robots', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                >
                  <option value="">افتراضي (يرث من إعدادات الموقع: {robotsDirective})</option>
                  <option value="index, follow">index, follow</option>
                  <option value="noindex, follow">noindex, follow</option>
                  <option value="index, nofollow">index, nofollow</option>
                  <option value="noindex, nofollow">noindex, nofollow</option>
                </select>
              </div>
            </div>
          </div>

          {/* Live Dual Preview: Page Header + Google SERP */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
              <p className="text-[11px] font-bold text-stone-500">معاينة الهيد الظاهر للعميل في هذا القسم</p>
              {activeMeta.kicker && (
                <p className="text-[11px] font-bold text-rose-700">{activeMeta.kicker}</p>
              )}
              <h5 className="text-lg font-extrabold text-stone-950">{activeMeta.h1}</h5>
              <p className="text-xs text-stone-600 leading-relaxed">
                {activeMeta.subtitle || activeMeta.description}
              </p>
              {activeMeta.ctaText && (
                <span className="inline-block px-3 py-1.5 rounded-lg bg-rose-700 text-white text-[11px] font-bold">
                  {activeMeta.ctaText}
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 mb-1">
                <Search className="w-3.5 h-3.5" />
                معاينة ظهور القسم في نتائج بحث Google
              </div>
              <p dir="ltr" className="text-[11px] text-emerald-700 font-mono text-right truncate">
                {origin}
                {activeRoute.path}
              </p>
              <p className="text-sm font-bold text-blue-700 leading-snug">{activeMeta.title}</p>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                {activeMeta.description}
              </p>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

