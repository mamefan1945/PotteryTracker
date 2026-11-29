# Pottery Manager Web / PWA

The browser-first edition lives in `/web`. It is a static web application and does not require a server-side database.

## Deploy to Cloudflare Pages

1. Create a Cloudflare account and open **Workers & Pages → Create → Pages → Connect to Git**.
2. Select `mamefan1945/PotteryTracker`.
3. Set the production branch to `main`.
4. Set the build command to `mkdir -p dist && cp -R web/. dist/ && cp assets/branding/app_icon.png dist/app-icon.png`.
5. Set the build output directory to `dist`.
6. Deploy. Cloudflare supplies an HTTPS `pages.dev` address.
7. In Pages settings, optionally attach a custom domain.

The repository's native Android/iOS workflows remain separate. Cloudflare Pages serves only the static files in `web/`.

## Install

- **iPhone/iPad:** open the HTTPS site in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the HTTPS site in Chrome and choose **Install app** or **Add to Home screen**.
- **Desktop:** use the browser's install option where available.

A service worker caches the application shell. IndexedDB stores records and links on the current browser/device. After the first successful load, core record management is designed to work offline.

## Local data and backups

- IndexedDB database: `pottery-manager-web`.
- Records preserve the native app's category/title/detail/stage/notes/photos/created-at model.
- Relationships are stored as canonical record-ID pairs and displayed from either side.
- Photos are resized to a maximum 1800-pixel edge and JPEG-encoded before local storage.
- Backup/restore uses the `pottery-manager-backup` JSON format, embedding photo bytes as base64.
- The web backup format is deliberately compatible with the native Flutter backup service: native records use `created_at` and JSON-encoded photo paths; links use `record_id` / `related_record_id`; photos are embedded in the top-level `photos` map.
- Use the browser file picker / download flow to save a backup in iCloud Drive, Google Drive, or another provider exposed by the device.

Backups are manual. This release does not perform automatic cloud uploads, scheduled backups, or live cross-device synchronization. Browser storage can be cleared by the user or evicted by the browser; backups are important.

## Compatibility note

The PWA uses IndexedDB, service workers, the HTML dialog element, and modern browser APIs. It is not yet certified for iOS 12 / iPhone 6. The older Safari version may need a compatibility layer or a simpler fallback before it can be considered supported. Do not treat the presence of an Add to Home Screen option as proof of full compatibility.

## Current scope

The first browser edition implements the Studio dashboard, Pieces, Materials, Firings, For Sale, Journal, record CRUD, cross-category relationships, finished-piece selection for sale listings, photos, marketplace draft text, and portable backups.

The browser edition is a parallel implementation during migration. Do not remove the native Flutter application until web feature parity, backup round-tripping, and target-device testing are complete.
