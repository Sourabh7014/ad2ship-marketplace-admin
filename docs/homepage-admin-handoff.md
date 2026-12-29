# Ad2Ship Admin Homepage Editor — Developer Handoff

## 1. Routes & Navigation

All 10 App Router routes are registered under `app/(panel)/(dashboard)/admin/homepages/` and exposed in the expandable **Homepage** sidebar group (`components/sidebar/admin-nav.config.ts`) and quick search (`components/sidebar/admin-quick-search.tsx`):

| Screen | Frontend Route | Access Required |
| --- | --- | --- |
| Overview | `/admin/homepages` | `homepage.read` |
| Flutter App Editor | `/admin/homepages/app` | `homepage.read` (`homepage.manage` / `homepage.publish` / `homepage.content.manage` per action) |
| Customer Website Editor | `/admin/homepages/web` | `homepage.read` |
| App Version History & Rollback | `/admin/homepages/app/versions` | `homepage.read` (`homepage.publish` to roll back / cancel schedule; `homepage.manage` to copy as draft) |
| Website Version History & Rollback | `/admin/homepages/web/versions` | `homepage.read` |
| Banners Library | `/admin/homepages/banners` | `homepage.read` (`homepage.content.manage` to upload/create/edit/toggle/delete) |
| Collections Library | `/admin/homepages/collections` | `homepage.read` (`homepage.content.manage` to create/edit/delete) |
| Homepage Campaigns | `/admin/homepages/campaigns` | `homepage.read` (`homepage.content.manage` to create/edit/toggle/delete) |
| App Tabs | `/admin/homepages/tabs` | `homepage.read` (`homepage.manage` to save) |
| Delivery Settings | `/admin/homepages/delivery-settings` | `homepage.read` (`homepage.manage` to save) |

Checkout delivery rules (`features/admin/settings/components/checkout-rules-view.tsx`) also link to `/admin/homepages/delivery-settings` when the admin has `homepage.read`, and `/admin/homepages/delivery-settings` links back to `/admin/settings/checkout` when the admin has `checkout.read`.

## 2. Permissions

Defined in `lib/admin-permissions.ts` (`ADMIN_PERMISSIONS`, `AdminPermission`, `ADMIN_ROUTE_PERMISSIONS`):

- `homepage.read`: sidebar group, quick search, all 10 routes, overview, draft reading, preview, shared library reads, option pickers, settings read, and version history.
- `homepage.manage`: create draft, add/edit/reorder/hide/show/remove sections and items, save App tabs, save Delivery settings.
- `homepage.content.manage`: upload images (`POST /admin/homepages/media`), create/edit/toggle/delete banners, collections, and homepage campaigns.
- `homepage.publish`: publish draft (`POST /publish`), schedule release (`POST /schedule`), cancel schedule (`DELETE /schedule`), and roll back past version (`POST /rollback`).

`SUPER_ADMIN` continues to bypass via `hasAdminPermission` (`lib/admin-permissions.ts`).

## 3. Architecture & File Layout

- Types & contracts: `types/homepages.ts`
- Core domain utilities:
  - `features/admin/homepages/api.service.ts` (`homepagesAdminService`)
  - `features/admin/homepages/homepage-rules.ts` (all 19 `SECTION_UI_META`, 10 `ITEM_KIND_LABEL`, slot/children/source/campaign rules, validators)
  - `features/admin/homepages/homepage-serializers.ts` (CREATE / minimal-diff PATCH serializers + `mergeReorderedSlotItems`)
  - `features/admin/homepages/homepage-dates.ts` (explicit `Asia/Kolkata` / `+05:30` IST helpers & server-relative countdowns)
  - `features/admin/homepages/homepage-draft-queue.ts` (`DraftMutationController`, serialized writes, `409 HOMEPAGE_DRAFT_CHANGED` halt)
  - `features/admin/homepages/homepage-media.ts` (5 MiB + JPG/PNG/WebP validation, credential classification, multipart XHR uploader)
- Shared components:
  - `features/admin/homepages/components/homepage-shared.tsx`
  - `features/admin/homepages/components/home-action-builder.tsx`
  - `features/admin/homepages/components/release-dialogs.tsx`
  - `features/admin/homepages/components/section-thumbnails.tsx`
- Screens & editors:
  - `features/admin/homepages/components/homepage-overview-view.tsx`
  - `features/admin/homepages/components/homepage-editor-view.tsx`
  - `features/admin/homepages/components/homepage-canvas.tsx`
  - `features/admin/homepages/components/homepage-inspector.tsx`
  - `features/admin/homepages/components/add-section-dialog.tsx`
  - `features/admin/homepages/components/server-preview-pane.tsx`
  - `features/admin/homepages/components/banners-view.tsx` & `banner-form-dialog.tsx`
  - `features/admin/homepages/components/collections-view.tsx` & `collection-form-dialog.tsx`
  - `features/admin/homepages/components/campaigns-view.tsx` & `campaign-form-dialog.tsx`
  - `features/admin/homepages/components/tabs-view.tsx`
  - `features/admin/homepages/components/delivery-settings-view.tsx`
  - `features/admin/homepages/components/versions-view.tsx`

## 4. API Proxy, Auth & Media Isolation

- Admin endpoints call `adminRequest` / `adminListRequest` under Next `/api/*` rewrite (`next.config.ts`), forwarding `/api/...` to `${apiBase}/admin/...`.
- Public live comparison in `ServerPreviewPane` calls `/api/user/home/{platform}` via `homepagesAdminService.getPublicLiveHomepage` using `fetch(..., { credentials: "omit" })` so `lib/axios.ts` never attaches `admin_token` to shopper routes.
- `HomepageMediaThumb` routes `/admin/...` assets through `<AuthenticatedImage />` (`fetchAdminFileBlob`) and `/user/...` product thumbnails via `/api/user/...` without admin credentials.
- Media upload uses `uploadHomepageMedia` (`XMLHttpRequest` `POST /api/homepages/media`, single `file` `FormData` field) with client-side 5 MiB + MIME/decode checks.

## 5. Backend Docs vs Implementation Discrepancies Recorded

1. `PRODUCT_CAROUSEL` vs `CATEGORY_DEAL_GRID` campaign rule (`homepage.resource.ts` line 261 vs `section-rules.ts` line 484): `HomeSectionTypeResource.campaign` is `true` for both, while `sectionSettingProblems` rejects `campaignId` on `PRODUCT_CAROUSEL` unless `source === "CAMPAIGN"`, but permits `campaignId` on `CATEGORY_DEAL_GRID` (`source === "MANUAL"`). `allowsSectionCampaign` in `homepage-rules.ts` implements this exact backend behavior.
2. `HomeCollectionRowResource` omits `status` (`ACTIVE`/`INACTIVE`/`SCHEDULED`/`EXPIRED`), exposing only `isActive` and `isLive`, unlike banners and campaigns.
3. `GET /admin/homepages/{platform}/draft` returns `data: null` when no draft exists even though `@ApiResult(HomeDraftResource)` documents `HomeDraftResource`.
4. `test/homepage.e2e.cjs` asserts `itemKinds.length === 9`, while `ITEM_FIELDS` in `section-rules.ts` actually defines 10 item kinds (including `COUPON`).

## 6. Verification Scope & Limitations

- **TypeScript (`pnpm.cmd run typecheck`)**: Passed (`exit code 0`) after final edits.
- **ESLint (`pnpm.cmd exec eslint <changed/created files>`)**: Passed (`exit code 0`, 0 errors, 0 warnings) after final edits.
- **Production Build (`pnpm.cmd run build`)**: Passed (`exit code 0`, all 45/45 routes including all 10 `/admin/homepages*` routes compiled cleanly; run with `BypassSandbox: true` after clearing stale `.next\cache\.tsbuildinfo`, and Next.js printed a security advisory recommendation for `16.4.2`).
- **Automated Unit & Mocked API Contract Tests**: 24/24 tests across 9 suites passed (`node --import ./features/admin/homepages/__tests__/ts-resolve.mjs --test features/admin/homepages/__tests__/homepage-core.test.ts features/admin/homepages/__tests__/homepage-contract.test.ts`). Verified all 38 JSON/Axios endpoint paths/methods/parameters/payloads + multipart upload + public live call + permissions + 19 section types / 10 item kinds + IST dates + draft queue conflict handling.
- **Live Browser Read-Only Inspection (`http://localhost:3002`)**:
  - Pass 1 (while an existing authenticated admin session was open in Chrome): Verified `/admin/homepages`, `/admin/homepages/app`, `/admin/homepages/web`, `/admin/homepages/banners`, `/admin/homepages/campaigns`, `/admin/homepages/tabs`, `/admin/homepages/delivery-settings`, and `/admin/homepages/app/versions` loaded (`HTTP 200` / `304`) with 0 console errors, 0 hydration warnings, 0 failed network requests, and `overflowX: false` across `1440x900`, `1024x768`, and `390x844`. During this read-only `GET` inspection, the local API already returned an empty APP `Draft v1` (`rev 1`, 0 sections) and no WEB draft; no write requests were executed by the agent.
  - Pass 2 (after final UI padding/label polish): The admin session token had expired, so fresh GET checks to `/admin/homepages/collections`, `/admin/orders`, `/admin/coupons`, `/admin/coupon-reports`, `/admin/catalog`, and `/admin/settings/checkout` redirected cleanly (`307` -> `/auth/login` `200`) with 0 console/network/hydration errors.
- **Untested in Live DB / R2**: Per task safety boundary (no writes to `marketplace_db` or shared R2), live mutations (`POST/PUT/PATCH/DELETE` draft edits, section/item creation, uploads, banner/collection/campaign saves, live `POST /preview`, publish, schedule, cancel schedule, and rollback) were verified via mocked contract/unit tests rather than live DB writes.
- **Customer App / Website**: Only the Admin Panel was built; customer Flutter app and customer Next.js storefront consumption changes were out of scope.


## 7. Flutter publishing and preview update, 17 December 2026

This check supersedes the verification snapshot in section 6 for the current working tree. The admin editor and libraries already existed. The Flutter app now consumes published APP content. Customer website consumption was outside this update.

- Keep the existing environment and proxy settings. With dependencies installed, run the admin development script on the configured port, sign in, then use **Homepage → Overview → App Editor** or **Website Editor**. See sections 1 and 2 for individual routes and required permissions. The owner checklist is in the Flutter repository at [docs/homepage-integration.md](../../app/docs/homepage-integration.md).
- Save banner and coupon selections in each platform's own draft, inspect its server preview, resolve blockers, then publish or schedule in IST. Restore a past live layout from its platform history with a reason. Recheck any pending schedule. Tabs, delivery settings, banner activation, collections and campaigns can change visible content immediately. Layout, order and copy require a release.
- Changes in `homepage-editor-view.tsx` and `server-preview-pane.tsx` refresh shared data on focus, hide results from previous filter contexts, limit shopper previews to active tabs, expose each WEB main slide and show banner copy. `homepage-dates.ts` and `homepage-rules.ts` support expiring previews and reward quantities without defaulting to one. New cases are in `__tests__/homepage-core.test.ts`.
- The Flutter app uses the existing customer API, retains the tab key, delivery type and pincode on shopper requests, and renders the nine APP section types. It distinguishes an unpublished version from demo mode. Install the updated app once, including the native external link plugin. Subsequent content releases can be checked with pull-to-refresh.
- The backend OpenAPI snapshot contains 39 operations. The mock Axios adapter covers 37 distinct JSON operations with 38 calls including APP and WEB draft creation. Multipart upload uses a fake XHR. The protected binary image path and credential routing are covered by helper assertions. Actual authenticated image bytes and uploads were not verified.
- The two Node suites in section 6 now pass 29 tests across 10 groups. The admin typecheck and scoped ESLint checks passed. HTTP HEAD requests without credentials returned 307 to the login page on all ten local admin routes. No authenticated browser session was available. Desktop and narrow-screen inspection, screenshots, two-session editing, drag interactions, real preview data and publish-to-device verification remain outstanding.
- Flutter fixture checks cover server order and tab changes, version zero, serviceability, banner and coupon actions, section pagination, link filters and campaign expiry. The full suite had 451 passes and one Windows temporary-file lock in the profile upload test. All 19 tests in that file passed on a separate run.
- No backend, database, storage, permissions or published content were changed. For end-to-end verification use an explicitly authorized isolated database and storage target. Check a draft on each platform, media upload and rendering, release conflicts, schedule activation, cancellation and rollback, then confirm fresh content in the app.
- Flutter analysis passed. Production build verification used a separate source copy with the frozen offline lockfile. The default Next 16.4.2 build reported SecurityFatalError and later Turbopack runs timed out in the PostCSS worker. The final `pnpm.cmd run build --webpack` compiled the updated sources, completed TypeScript, generated 45/45 pages and listed all 10 homepage routes, then exited 1 with SecurityFatalError. No checks were disabled. Address the Next.js dependency warning in a dedicated update and rerun the default build before deploying.
