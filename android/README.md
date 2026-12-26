# Android (TWA) build

The game ships as a Trusted Web Activity wrapping the GitHub Pages deployment.

## Build the APK (CI)

1. Run the **Build Android APK (TWA)** workflow (`.github/workflows/android-apk.yml`) via `workflow_dispatch`.
2. It generates a signing key, builds `app-release-signed.apk` with Bubblewrap, and prints the key's SHA256 fingerprint.
3. Download the `kurdcastle-apk` artifact and install the APK on the device.

## Remove the browser URL bar (optional, full TWA)

1. Copy the printed SHA256 fingerprint into `public/.well-known/assetlinks.json` (replace `REPLACE_WITH_CI_FINGERPRINT`).
2. Push → Pages redeploy → the TWA verifies Digital Asset Links and runs fullscreen.
   Until then `fallbackType: customtabs` keeps the game fully playable with a minimal toolbar.

## Local build (needs JDK 17 + Android SDK)

```bash
npm i -g @bubblewrap/cli
cp android/twa-manifest.json twa-manifest.json
keytool -genkeypair -keystore android.keystore -alias android -keyalg RSA -keysize 2048 -validity 10000 -storepass android -keypass android -dname "CN=KurdCastle"
bubblewrap updateConfig --jdkPath="$JAVA_HOME" --androidSdkPath="$ANDROID_SDK_ROOT"
bubblewrap update --skipVersionUpgrade   # generates the Gradle project from twa-manifest.json
BUBBLEWRAP_KEYSTORE_PASSWORD=android BUBBLEWRAP_KEY_PASSWORD=android bubblewrap build --skipPwaValidation
```

`update` downloads the launcher icons from `iconUrl`; if Pages is not live yet, serve `dist/` locally and point the icon URLs at it first (the CI workflow does exactly this).
