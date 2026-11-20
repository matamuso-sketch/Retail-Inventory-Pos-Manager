import fs from 'fs';
import path from 'path';

const resDir = path.resolve('android/app/src/main/res');
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

// 1. Ensure AndroidManifest.xml declares launcher icon, roundIcon, and app_name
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

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 2. Ensure values/strings.xml keeps app name as "Retail POS"
const valuesDir = path.join(resDir, 'values');
ensureDir(valuesDir);

const stringsPath = path.join(valuesDir, 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml
    .replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">Retail POS</string>')
    .replace(
      /<string name="title_activity_main">[^<]*<\/string>/,
      '<string name="title_activity_main">Retail POS</string>'
    );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
}

// 3. Ensure ic_launcher_background.xml & colors.xml use #00A651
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
    <color name="ic_launcher_background">#00A651</color>
    <color name="splash_background">#00A651</color>
</resources>
`;
if (fs.existsSync(colorsPath)) {
  let existing = fs.readFileSync(colorsPath, 'utf8');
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
  ensureColor('ic_launcher_background', '#00A651');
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
        <item name="android:windowSplashScreenBackground">@color/splash_background</item>
        <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="android:windowSplashScreenIconBackgroundColor">@color/ic_launcher_background</item>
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

console.log('Android branding verified: Retail POS | #00A651 | launcher, roundIcon, adaptive icon, splash.');
