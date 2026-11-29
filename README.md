# Pottery Manager

A pottery studio manager with a browser-first, offline-capable Progressive Web App and companion Flutter builds for Android and iOS.

## Project goals

- Track pottery pieces from clay preparation through completion.
- Organize clay bodies, glazes, glaze recipes, ingredients, and test tiles.
- Record kiln loads, firing schedules, cone targets, and firing results.
- Keep a dated studio journal for observations, experiments, glaze tests, ideas, and photo records.
- Link records across Pieces, Materials, Firings, For Sale, and Journal so related studio history is visible from either side.
- Work offline, with portable full-studio backups that include records, relationships, and photos.

## Technology

- Static browser application in `web/`, installable as a Progressive Web App.
- IndexedDB for local browser storage and offline operation.
- Flutter/Dart native application retained during the web migration.
- GitHub Actions validation for the web app and native build checks.

## Current status

**Early functional prototype.** The app has an offline SQLite store with add, edit, list, and delete flows for pottery pieces, materials, kiln firing records, and finished items for sale, and dated studio journal entries. Journal entries support categories, optional project/topic details, and photos. Records can be linked across tabs; links are stored once and shown from both records. For Sale records must reference a piece at the Finished stage. Records and photos persist on the device. Marketplace listing drafts can be prepared and copied for manual review and publishing. Portable JSON backup and restore is available from the backup icon. Backups include all records, relationships, and embedded photos and can be saved or selected through the device file picker (including iCloud Drive or Google Drive when available as file locations). Restore replaces the current device data after confirmation. Direct background cloud synchronization and scheduled cloud backups are not implemented.

## Web app / PWA

The browser-first implementation is in [`web/`](web/). It includes the Studio dashboard, all five record areas, cross-category links, photos, marketplace listing drafts, and portable backups. Its JSON backup format is compatible with the native app backup service. It stores data locally in each browser and does not yet synchronize devices or upload backups automatically.

Deployment instructions for Cloudflare Pages, installation, offline behavior, backup compatibility, and older Safari limitations are in [Web / PWA documentation](docs/WEB_PWA.md). Configure Cloudflare Pages with the repository root as the project root, no build command, and `web` as the output directory. A dedicated Web PWA CI workflow checks JavaScript syntax and required PWA assets.

The web app is being validated in parallel; the Flutter native app is intentionally retained until feature parity, backup round-tripping, and device testing are complete.

## Build locally

Install the Flutter stable SDK, then run:

```bash
flutter create --platforms=android,ios --project-name pottery_tracker .
flutter pub get
flutter run
```

The `flutter create` command generates the native Android and iOS runner projects. If those folders already exist, do not regenerate them unnecessarily.

## CI builds

GitHub Actions runs on pushes and pull requests to `main`. Android produces release APK artifacts. The iOS workflow builds an unsigned, arm64 device-targeted IPA for SideStore and uploads it as the `pottery-manager-ios-sidestore-ipa` artifact (30-day retention). Each tester signs the IPA on their own device with their own free Apple Account; free signatures require refresh every seven days and SideStore's free-account app limits apply. See [SideStore iPhone testing](docs/IOS_SIDESTORE_TESTING.md) for setup, installation, and update instructions. TestFlight distribution still requires Apple signing credentials and an Apple Developer Program membership.

## License

MIT. See [LICENSE](LICENSE). The app includes an **About → Open-source licenses** screen that displays the app's MIT notice and the license notices registered by Flutter and its dependencies. Flutter's license registry supplies the third-party notices at runtime, including transitive packages.
