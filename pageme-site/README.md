# PageMe website

This is a static website and can be served directly by GitHub Pages.

The visual user guide is published at `guide.html`. Its chapters and stable deep links are defined in `guide-data.js`; screenshots live in `assets/guide/`.

## Local preview

From this directory, run a static server and open the printed URL:

```powershell
python -m http.server 4173
```

## Google Play configuration

`site-config.js` contains the public Google Play listing URL. While `downloadAvailable` is false, the site shows a release-pending notice and does not link visitors to a listing they cannot use.

After the production release is live, verify that a Google account outside the tester lists can install PageMe in a launch country. Then set `downloadAvailable` to `true` and deploy. No page markup change is required.

GitHub Pages publishes only the static website; installation and updates are handled by Google Play.

## Branded domain and status links

The original GitHub Pages site stays active for existing app versions and store links.
`getpageme.app` is deployed from the same source by the
[`getpageme-web` workflow](https://github.com/ayodelemartinsabiwo/getpageme-web/actions).
Run that workflow after updating the source site, and check both sites.

Before switching the backend's `PAGEME_STATUS_LINK_BASE_URL` to
`https://getpageme.app/page.html?s=`, verify HTTPS and the root
`/.well-known/assetlinks.json` on both hosts using the Play **app-signing**
certificate. Install the compatible build through Play and test cold/warm link
opening for both hosts and browser fallback on a phone without PageMe.

## Product Hunt launch gate

The launch kit lives in `product-hunt/`. Do not submit or schedule the Product Hunt post until public Google Play installation and live two-account UCN messaging have both passed. Product Hunt outreach must ask for visits, testing, and honest feedback rather than upvotes.

## Play release signing

The Android App Bundle uses the dedicated PageMe signing key and Google Play App Signing. The local keystore and credentials remain excluded from source control and must be backed up securely. Configure the four `PAGEME_KEYSTORE_*` environment variables documented in `../pageme-mobile/docs/RELEASE_AND_PRIVACY_NOTES.md`, build the release bundle, and verify its signature before uploading it to Play Console. Do not use Android's shared debug key for a Play release.
