import { useEffect } from 'react';

interface SeoMetaInput {
  title: string;
  description: string;
  keywords?: string;
  ogImage?: string;
  robots?: string;
  googleVerification?: string;
  canonicalPath?: string;
  ogType?: 'website' | 'product';
  jsonLd?: Record<string, unknown>;
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string) {
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function useSeoMeta(meta: SeoMetaInput) {
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const origin = window.location.origin;
    const path = meta.canonicalPath ?? window.location.pathname;
    const canonicalUrl = `${origin}${path.startsWith('/') ? path : `/${path}`}`;
    const resolvedOgImage = meta.ogImage
      ? meta.ogImage.startsWith('http')
        ? meta.ogImage
        : `${origin}${meta.ogImage.startsWith('/') ? meta.ogImage : `/${meta.ogImage}`}`
      : '';

    document.title = meta.title;

    upsertMetaTag('name', 'description', meta.description);
    if (meta.keywords) {
      upsertMetaTag('name', 'keywords', meta.keywords);
    }
    upsertMetaTag('name', 'robots', meta.robots || 'index, follow');

    if (meta.googleVerification && meta.googleVerification.trim()) {
      upsertMetaTag('name', 'google-site-verification', meta.googleVerification.trim());
    }

    // OpenGraph
    upsertMetaTag('property', 'og:type', meta.ogType || 'website');
    upsertMetaTag('property', 'og:site_name', 'مودانا للأزياء');
    upsertMetaTag('property', 'og:locale', 'ar_AR');
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    if (resolvedOgImage) {
      upsertMetaTag('property', 'og:image', resolvedOgImage);
    }

    // Twitter Cards
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);
    if (resolvedOgImage) {
      upsertMetaTag('name', 'twitter:image', resolvedOgImage);
    }

    // Canonical Link
    upsertCanonicalLink(canonicalUrl);

    // Schema.org JSON-LD
    if (meta.jsonLd) {
      let script = document.getElementById('modana-jsonld') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'modana-jsonld';
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(meta.jsonLd);
    }
  }, [
    meta.title,
    meta.description,
    meta.keywords,
    meta.ogImage,
    meta.robots,
    meta.googleVerification,
    meta.canonicalPath,
    meta.ogType,
    meta.jsonLd,
  ]);
}
