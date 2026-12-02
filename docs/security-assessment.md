# Numero Ventures security assessment

Assessment date: 2 December 2026. Scope: repository source, local SQLite/D1 schemas, Cloudflare Worker/API, React client, upload routes, project configuration and npm audit output. This is a source-level, risk-focused assessment; it is not a penetration test or compliance certification.

## Architecture and attack surface

- **Frontend:** React 18, TypeScript and Vite; browser routes under `/`, `/properties`, `/property/:slug`, `/blogs`, `/blog/:slug`, `/about`, `/contact`, and `/staff/*`.
- **Production backend:** Hono Worker (`server/worker.mjs`) with Cloudflare D1 (`DB`) and static assets (`ASSETS`). The Cloudflare project is defined in `cloudflare.config.ts`.
- **Local backend:** Hono on Node with SQLite (`server/index.mjs`); this is a separate implementation and is not the Cloudflare production runtime.
- **Data:** D1/SQLite `users`, `sessions`, `records` (JSON payloads by collection), and `media`. There are no relational property/lead tables in the checked-in schema; generic records are keyed by collection and ID.
- **Authentication:** opaque random cookie token, SHA-256 token hash in `sessions`, role stored in `users`, and absolute seven-day expiry. Worker uses PBKDF2; local Node uses scrypt. Local test-account data is ignored by Git.
- **Integrations:** OpenAI chat and Mapbox token delivery. No payment, email, SMS, inbound webhook, scheduled job, or queue routes were found.
- **Uploads:** authenticated media API stores WebP/WebM content in D1; local server stores media under its ignored data directory.
- **Infrastructure:** `numero-ventures` Worker, `workers.dev` enabled, custom public URL configured, D1 binding configured, observability/logging/traces configured. Dashboard DNS, WAF, TLS mode, Cloudflare account roles, backups, and retention settings were not accessible for verification.

### API inventory

| Surface | Routes | Access and effect |
| --- | --- | --- |
| Health/session | `GET /api/health`, `GET /api/auth/session` | Public health; session returns current account only. |
| Authentication | `POST /api/auth/login`, `POST /api/auth/logout`, `PATCH /api/auth/password` | Login rate limited; logout invalidates cookie session; password change now verifies current password and invalidates sessions. |
| Staff accounts | `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id` | Administrator only; account creation, role changes, disable and reset; sessions are revoked on role/status/password changes. |
| Configuration/functions | `GET /api/config`, `POST /api/functions/:name` | Mapbox token is a public browser token; chat input is bounded and rate limited. |
| Data | `GET/POST/PATCH/DELETE /api/data/:table` | Public read is limited to public collections; writes are role checked or restricted public submissions/chat. Mutations use field allowlists and identifier-scoped updates. |
| Media | `POST /api/storage/:bucket/*`, `GET/DELETE /api/storage/:bucket`, `GET /api/files/:bucket/*` | Upload/list/delete require an allowed role and bucket; public file retrieval serves stored media. |
| Image import | `POST /api/admin/import-image` (Worker) | Admin only; URL host and destination path allowlisted. |
| Events | `GET /api/events` | Analytics-authorized staff only; no record payload is broadcast. |
| Property/SEO | `GET /api/public/properties/:slug`, `GET /property/:slug`, sitemap and `robots.txt` routes | Public listings only; internal seller fields are excluded from JSON API responses. |
| Local-only SEO | `GET /blog/:slug`, `GET /properties/:category`, `GET /locations/:location` | Local Node server renders escaped metadata/snapshots; Cloudflare Worker falls through to SPA for these paths. |
| Static frontend | all other browser paths/assets | Served from Worker static assets or local `dist`. Staff routes are marked noindex. |

## Changes implemented

- Added server-side per-role permissions for collection reads/writes, storage buckets, account administration, and analytics event access. UI visibility remains supplementary; requests are checked in both API implementations.
- Added strict public property/blog/settings field selection, hidden/demo listing filtering, safe filter/pagination bounds, record allowlists, body limits, single-record mutation requirements, and public-write/chat input limits.
- Restricted chat conversation updates to the conversation ID and high-entropy session ID; browser chat identifiers now use `crypto.randomUUID()`.
- Restricted media upload/list/delete by role and bucket; retained MIME, file-signature, WebP/WebM, and D1 size checks.
- Added Cloudflare rate-limit bindings for login, public submissions/uploads, and chat. Worker rate-limited routes fail closed if their binding is missing. Local Node implementation uses bounded in-process throttles and is not a distributed production limiter.
- Added CSP, frame denial, MIME sniffing protection, referrer and permissions policies, HTTPS HSTS, cross-origin mutation checks, and no-store caching for private APIs.
- Raised the Worker’s new password hash format to PBKDF2-HMAC-SHA256 with 600,000 iterations and upgrades legacy 100,000-iteration hashes after successful authentication. Node uses `scryptSync`; secrets/passwords remain outside source and client output.
- Password changes require the current password and a 12-character minimum; staff password/role/active changes revoke sessions. Important auth/account/data actions create non-user-editable audit records in the generic records table.
- Updated the footer bottom bar to logo blue `#005aba`, with white text/roof details and red trim. White text on this blue has sufficient contrast for normal text.
- Added `tests/security.test.ts` for public field exposure, anonymous property-write denial, demo property hiding, and security headers.

## Findings and disposition

| Severity | Finding | Evidence / remediation | State |
| --- | --- | --- | --- |
| High | Public property JSON could expose seller/internal fields; demo listings could be resolved by detail API. | `publicFields()` allowlists fields; public detail endpoint omits seller/internal data and returns 404 for demo listings. | Fixed and regression tested. |
| High | Generic record writes accepted arbitrary fields/IDs and broad update filters. | Allowlisted fields, controlled server-generated IDs for public records, input limits, and mandatory ID filters applied to both APIs. | Implemented; core public cases tested. Full role matrix not exhaustively tested. |
| High | Public chat IDs were predictable and public conversation mutation lacked session ownership constraints. | Browser UUIDs and server-enforced matching conversation/session filters; chat data not exposed through public reads. | Implemented; no dedicated end-to-end chat test yet. |
| High | Login/public submission/chat abuse had no production API limiter. | Added Cloudflare rate-limit bindings and route limits. | Code/config implemented. Remote binding/deployment behavior not verified because Cloudflare authentication is unavailable. |
| Medium | Missing browser security headers and private API cache controls. | Added CSP, HSTS on HTTPS, X-Frame-Options, Referrer-Policy, Permissions-Policy, nosniff and private API no-store. | Worker headers tested; CSP compatibility in a real browser not verified. |
| Medium | Some staff roles could call upload routes outside their assigned feature area; media removal had weak input bounds. | Bucket permission checks and bounded path validation added to both servers. | Implemented; not separately regression tested yet. |
| Medium | Password update did not require the current password; Worker PBKDF2 work factor was 100,000. | Current-password verification, 12-character minimum, 600,000-iteration versioned PBKDF2 with legacy rehash on login. | Implemented; full login migration not exercised against remote D1. |
| Medium | Sensitive operations lacked attributable event records. | Audit records for login/logout/password, account creation/changes and business record mutations. | Partial. No alerting, retention policy, separate append-only store, source IP capture, or complete event coverage. |
| High | Dependency advisory snapshot reports 22 packages (2 critical, 14 high, 6 moderate). | `npm audit --omit=dev --json` found advisories including `cross-spawn`, `proxy-addr`, React Router and PostCSS. `npm audit fix --omit=dev` could not reach `registry.npmjs.org` (`EAI_AGAIN`); no versions were changed blindly. | Outstanding pending registry access and compatibility review. |
| Medium | Admin MFA, verified password reset, idle timeout/session rotation and suspicious-login notifications are absent. | Existing product has admin-managed password reset only; no email reset provider or MFA integration exists. | Outstanding product/integration work. |
| Medium | Cloudflare account security/configuration and D1 backup/retention were not inspectable. | CLI reports unauthenticated; dashboard DNS/WAF/TLS/deployment settings could not be read. | Requires account access and operational review. |
| Informational | No consent/retention/privacy request workflow could be confirmed from code. | Contact and lead data include phone/email/messages; no data-subject request process is present in the repository. | Legal/operational review required; this report does not claim Kenya Data Protection Act compliance. |

## Verification

- `npm run test:unit -- --run`: passed, 6 tests across 2 files.
- `node --check server/worker.mjs`, `node --check server/index.mjs`, and `git diff --check`: passed after source edits at the time they were run; repeat after any later edits.
- `npx tsc -p tsconfig.app.json --noEmit`: passed.
- `npm run build`: passed; Vite reported existing large client chunk and dynamic/static import warnings.
- `npm audit --omit=dev`: returned 22 advisory findings. Attempted remediation could not reach npm registry; this remains unresolved.
- Cloudflare account check: `cf auth whoami` reports `authenticated: false`. No remote D1 writes, config changes, or deployment were performed.

## Deployment and remaining security work

Before deploying, authenticate the configured Cloudflare account, verify the exact Worker and D1 binding, run the current `cf deploy --dry-run`, and then deploy the reviewed build. Verify the rate-limit binding declarations against the target account/runtime and smoke-test login, public property fields, admin role enforcement, uploads, CSP, and no-store headers on the deployed host. Do not run production database mutations as part of these checks.

After registry connectivity is available, apply security updates compatible with the lockfile and rerun the complete test/build/type-check/audit suite. Separately plan MFA/recovery, idle session expiry, complete audit-event coverage and alerting, backups/retention, privacy notices/data requests, and legal review.
