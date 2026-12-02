import { Helmet } from "react-helmet-async";

const siteUrl = (import.meta.env.VITE_SITE_URL || "https://numeroventureltd.co.ke").replace(/\/$/, "");

export function canonicalUrl(path: string) {
  return new URL(path.startsWith("/") ? path : `/${path}`, `${siteUrl}/`).toString();
}

export function Seo({
  title,
  description,
  path,
  image,
  canonical,
  socialTitle,
  socialDescription,
  type = "website",
  noindex = false,
  structuredData,
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  canonical?: string | null;
  socialTitle?: string | null;
  socialDescription?: string | null;
  type?: "website" | "article";
  noindex?: boolean;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}) {
  const defaultUrl = canonicalUrl(path);
  let url = defaultUrl;
  if (canonical) {
    try { if (new URL(canonical).origin === new URL(defaultUrl).origin) url = canonical; } catch { /* Ignore malformed custom canonical URLs. */ }
  }
  const socialImage = image || canonicalUrl("/numero-ventures-logo.webp");
  const sharingTitle = socialTitle || title;
  const sharingDescription = socialDescription || description;

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large"} />
      <link rel="canonical" href={url} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content="Numero Ventures Ltd." />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={sharingTitle} />
      <meta property="og:description" content={sharingDescription} />
      <meta property="og:image" content={socialImage} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={sharingTitle} />
      <meta name="twitter:description" content={sharingDescription} />
      <meta name="twitter:image" content={socialImage} />
      {structuredData && <script type="application/ld+json">{JSON.stringify(structuredData)}</script>}
    </Helmet>
  );
}
