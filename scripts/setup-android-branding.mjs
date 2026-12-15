import fs from 'fs';
import path from 'path';

const resDir = path.resolve('android/app/src/main/res');
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
const appGradlePath = path.resolve('android/app/build.gradle');
const javaSrcRoot = path.resolve('android/app/src/main/java');

const APP_VERSION_NAME = '1.6';
const APP_VERSION_CODE = 16;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

// 1. Ensure AndroidManifest.xml declares launcher icon, roundIcon, permissions, and Samsung A02 compatibility flags
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:icon=')) {
    manifest = manifest.replace('<application', '<application\n        android:icon="@mipmap/ic_launcher"');
  } else {
    manifest = manifest.replace(/android:icon="[^"]*"/, 'android:icon="@mipmap/ic_launcher"');
  }

  if (!manifest.includes('android:roundIcon=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:roundIcon="@mipmap/ic_launcher_round"'
    );
  } else {
    manifest = manifest.replace(
      /android:roundIcon="[^"]*"/,
      'android:roundIcon="@mipmap/ic_launcher_round"'
    );
  }

  // Samsung Galaxy A02 & Android 10/11 Go compatibility: force extraction of native libraries (.so)
  if (!manifest.includes('android:extractNativeLibs=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:extractNativeLibs="true"'
    );
  } else {
    manifest = manifest.replace(
      /android:extractNativeLibs="[^"]*"/,
      'android:extractNativeLibs="true"'
    );
  }

  // Prevent OOM during APK unpack/run on budget 2GB/3GB RAM devices like Galaxy A02
  if (!manifest.includes('android:largeHeap=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:largeHeap="true"'
    );
  }

  // Support file storage on Android 10 (Galaxy A02 base OS)
  if (!manifest.includes('android:requestLegacyExternalStorage=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:requestLegacyExternalStorage="true"'
    );
  }

  if (!manifest.includes('android:usesCleartextTraffic=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:usesCleartextTraffic="true"'
    );
  }

  if (!manifest.includes('android.permission.INTERNET')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>'
    );
  }

  if (!manifest.includes('android.permission.CAMERA')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>'
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 2. Ensure values/strings.xml keeps app name as "Muso POS"
const valuesDir = path.join(resDir, 'values');
ensureDir(valuesDir);

const stringsPath = path.join(valuesDir, 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml
    .replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">Muso POS</string>')
    .replace(
      /<string name="title_activity_main">[^<]*<\/string>/,
      '<string name="title_activity_main">Muso POS</string>'
    );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
}

// 3. Ensure ic_launcher_background.xml & colors.xml use #00A651 (no duplicate color names across files)
const bgColorXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#00A651</color>
</resources>
`;
fs.writeFileSync(path.join(valuesDir, 'ic_launcher_background.xml'), bgColorXml, 'utf8');

const colorsPath = path.join(valuesDir, 'colors.xml');
const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#00A651</color>
    <color name="colorPrimaryDark">#008E45</color>
    <color name="colorAccent">#00A651</color>
    <color name="splash_background">#00A651</color>
</resources>
`;
if (fs.existsSync(colorsPath)) {
  let existing = fs.readFileSync(colorsPath, 'utf8');
  existing = existing.replace(/\s*<color name="ic_launcher_background">[^<]*<\/color>/g, '');
  const ensureColor = (name, value) => {
    const re = new RegExp(`<color name="${name}">[^<]*</color>`);
    if (re.test(existing)) {
      existing = existing.replace(re, `<color name="${name}">${value}</color>`);
    } else {
      existing = existing.replace(
        '</resources>',
        `    <color name="${name}">${value}</color>\n</resources>`
      );
    }
  };
  ensureColor('splash_background', '#00A651');
  ensureColor('colorPrimary', '#00A651');
  ensureColor('colorPrimaryDark', '#008E45');
  ensureColor('colorAccent', '#00A651');
  fs.writeFileSync(colorsPath, existing, 'utf8');
} else {
  fs.writeFileSync(colorsPath, colorsXml, 'utf8');
}

// 4. Ensure Adaptive Icons (ic_launcher & ic_launcher_round) in mipmap-anydpi-v26
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
ensureDir(anydpiDir);
const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveIconXml, 'utf8');
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveIconXml, 'utf8');

// 5. Ensure Splash Screen & Android window background use #00A651 + logo
const stylesPath = path.join(valuesDir, 'styles.xml');
if (fs.existsSync(stylesPath)) {
  let stylesXml = fs.readFileSync(stylesPath, 'utf8');
  if (stylesXml.includes('Theme.SplashScreen')) {
    stylesXml = stylesXml.replace(
      /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/,
      `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/splash_background</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="windowSplashScreenIconBackgroundColor">@color/ic_launcher_background</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`
    );
  } else {
    stylesXml = stylesXml.replace(
      /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/,
      `<style name="AppTheme.NoActionBarLaunch" parent="Theme.AppCompat.NoActionBar">
        <item name="android:background">@drawable/splash</item>
        <item name="android:windowBackground">@color/splash_background</item>
    </style>`
    );
  }
  if (!stylesXml.includes('android:windowBackground') && stylesXml.includes('AppTheme.NoActionBar')) {
    stylesXml = stylesXml.replace(
      /(<style name="AppTheme\.NoActionBar"[^>]*>)/,
      `$1\n        <item name="android:windowBackground">@color/splash_background</item>`
    );
  }
  fs.writeFileSync(stylesPath, stylesXml, 'utf8');
}

const valuesV31Dir = path.join(resDir, 'values-v31');
ensureDir(valuesV31Dir);
const isSplashThemeParent =
  fs.existsSync(stylesPath) && fs.readFileSync(stylesPath, 'utf8').includes('Theme.SplashScreen');

const v31StylesXml = isSplashThemeParent
  ? `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/splash_background</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="windowSplashScreenIconBackgroundColor">@color/ic_launcher_background</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`
  : `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.AppCompat.NoActionBar">
        <item name="android:background">@drawable/splash</item>
        <item name="android:windowBackground">@color/splash_background</item>
        <item name="android:windowSplashScreenBackground">@color/splash_background</item>
        <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="android:windowSplashScreenIconBackgroundColor">@color/ic_launcher_background</item>
    </style>
</resources>
`;
fs.writeFileSync(path.join(valuesV31Dir, 'styles.xml'), v31StylesXml, 'utf8');

// 6. Ensure persistent signing keystore, v1/v2 signatures, and 32-bit (armeabi-v7a) ABI support for devices like Samsung Galaxy A02
const keystoreSrc = path.resolve('scripts/debug.keystore');
const keystoreDest = path.resolve('android/app/debug.keystore');
if (fs.existsSync(keystoreSrc)) {
  fs.copyFileSync(keystoreSrc, keystoreDest);
}

if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${APP_VERSION_CODE}`)
    .replace(/versionName\s+"[^"]*"/, `versionName "${APP_VERSION_NAME}"`);

  // Explicitly support 32-bit (armeabi-v7a) alongside 64-bit for Samsung Galaxy A02 MT6739
  if (!gradle.includes('abiFilters')) {
    gradle = gradle.replace(
      /(versionName\s+"[^"]*")/,
      `$1\n        ndk {\n            abiFilters 'armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'\n        }`
    );
  }

  // Configure deterministic signing so updates don't fail with "App not installed" (INSTALL_FAILED_UPDATE_INCOMPATIBLE)
  if (!gradle.includes('signingConfigs') && fs.existsSync(keystoreDest)) {
    gradle = gradle.replace(
      /(android\s*\{)/,
      `$1\n    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n            v1SigningEnabled true\n            v2SigningEnabled true\n        }\n    }`
    );
    if (gradle.includes('buildTypes {') && gradle.includes('debug {')) {
      gradle = gradle.replace(
        /(buildTypes\s*\{[\s\S]*?debug\s*\{)/,
        `$1\n            signingConfig signingConfigs.debug`
      );
    }
  }

  fs.writeFileSync(appGradlePath, gradle, 'utf8');
}

const variablesGradlePath = path.resolve('android/variables.gradle');
if (fs.existsSync(variablesGradlePath)) {
  let varGradle = fs.readFileSync(variablesGradlePath, 'utf8');
  varGradle = varGradle.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 22');
  fs.writeFileSync(variablesGradlePath, varGradle, 'utf8');
}

// 7. Keep MainActivity clean with persistent WebView DOM storage enabled for offline localStorage
const mainActivityPath = findMainActivity(javaSrcRoot);
if (mainActivityPath) {
  const mainDir = path.dirname(mainActivityPath);
  const oldPluginPath = path.join(mainDir, 'MusoUpdaterPlugin.java');
  if (fs.existsSync(oldPluginPath)) {
    fs.unlinkSync(oldPluginPath);
  }
  const mainJava = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = mainJava.match(/package\s+([a-zA-Z0-9_.]+)\s*;/);
  const pkgName = pkgMatch ? pkgMatch[1] : 'com.matamuso.retailpos';

  const updatedMainJava = `package ${pkgName};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int CAMERA_PERMISSION_REQUEST_CODE = 1001;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.CAMERA},
                    CAMERA_PERMISSION_REQUEST_CODE
            );
        }
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            settings.setMediaPlaybackRequiresUserGesture(false);
            this.bridge.getWebView().setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }
            });
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, updatedMainJava, 'utf8');
}

console.log(
  `Android bundled branding verified: Muso POS | v${APP_VERSION_NAME} (${APP_VERSION_CODE}) | #00A651.`
);
