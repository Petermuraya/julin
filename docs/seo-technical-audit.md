# SEO and AEO implementation audit

Updated: 2 December 2026

## Implemented

- Public page metadata uses the existing `Seo` component; core pages include canonical, social metadata and relevant JSON-LD.
- Property search metadata covers both sale and rental intent. Filtered search combinations are `noindex` and point to the clean `/properties` canonical.
- Property records can carry an admin managed sale/rent purpose, SEO title and description, custom slug, same-site canonical, social image and noindex choice.
- Property detail pages include server rendered snapshots, location and offer structured data, canonical metadata, and social previews in both the Node server and Cloudflare worker.
- Sitemap index splits static pages, services, guides, inventory categories/locations, available properties, and blogs. The vehicle sitemap is empty while there is no vehicle inventory model or public vehicle route.
- Sitemap entries omit demo, noindex and unavailable inventory. Category and location sitemap URLs are created only when supported by current available inventory.
- `robots.txt` is aligned across the static file and both server implementations. Filtered pages are crawlable so search engines can see their `noindex` directive.
- FAQ content and FAQPage structured data are based on the actual services and distinguish Numero's support from official registry, legal, or financial advice.
- Qualitative keyword map and editorial roadmap preserve page intent, avoid unverified volume claims, and gate legal/tax content on review.

## Remaining gaps and required inputs

- **Vehicle SEO:** no vehicle entity, inventory workflow, public vehicle routes, or staff permissions exist in this project. Do not publish vehicle pages or claim vehicle inventory until the business confirms the product scope and supplies a model. The sitemap endpoint is ready but intentionally empty.
- **Keyword metrics:** no Search Console, Ads keyword planner, or third party keyword data is connected. The map contains qualitative query clusters only. Monthly search volume, difficulty, and traffic forecasts must be imported from a named, dated source before being presented as measured.
- **Search Console and GA4:** no verified property, measurement ID, credentials, or conversion definitions are configured. Existing first party page view/lead records are not Search Console ranking data and should not be labeled as such. Connect accounts and define consent, retention, and lead event rules before adding external tracking.
- **Admin SEO dashboard/RBAC:** property SEO fields use the existing property editor and established backend access controls. A separate keyword ranking/reporting dashboard requires connected data and business ownership decisions. Do not treat staff only UI as a substitute for backend authorization.
- **Production validation:** verify the deployed hostname, canonical host, HTTPS redirects, sitemap submission, Search Console ownership, structured data output, analytics consent behavior, and lead event attribution after deployment.

## Data handling policy

Do not invent search volumes, keyword difficulty, rankings, revenue, conversion rates, or property facts. Keep a source and capture date beside imported metrics. Draft suggested titles/descriptions from verified listing fields; editors remain responsible for accuracy and legal review. Search engines may choose a different displayed title or snippet.

## Acceptance checks

- `npm run build` completes.
- `node --check server/index.mjs` and `node --check server/worker.mjs` complete.
- Inspect sitemap index and each split endpoint on both deployments; confirm only canonical public URLs appear.
- Inspect a real available listing with sale and rental purposes; compare its HTML title, description, canonical, social image and JSON-LD with the rendered page.
- Confirm sold, demo and `noindex` listings are omitted from sitemaps and carry noindex where served.
- Confirm `/admin`, `/staff`, and `/api/` crawling rules, and verify public routes remain accessible.
