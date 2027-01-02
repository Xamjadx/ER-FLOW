# دليل تجهيز ورفع تطبيق ER-Flow Triage (أندرويد + آيفون)
# ER-Flow Triage — Android (Google Play) & iOS (App Store) Build & Store Guide

- **App Name:** `ER-Flow Triage`
- **Package Name / Bundle ID:** `com.erflow.triage`
- **Version:** `5.2.0` (`versionCode: 52` / `CURRENT_PROJECT_VERSION: 52`)
- **Framework:** Capacitor 7 (`@capacitor/android`, `@capacitor/ios`, `@capacitor-firebase/authentication`, `@capacitor/app`, `@capacitor/status-bar`, `@capacitor/splash-screen`)
- **Live Privacy Policy URL:** `https://er-flow-triage.cloud.run/privacy.html`

---

## 1. مزامنة أي تحديث جديد من موقع الويب إلى التطبيقين (أمر واحد)

كلما عدّلت شيئًا في الموقع الرئيسي (`index.html`, `js/`, `css/`, `assets/`)، نفّذ داخل مجلد `mobile/`:

```bash
cd mobile
npm install
npm run sync
```

هذا الأمر ينسخ ملفات الويب النظيفة تلقائيًا إلى `mobile/www/` ثم يحدّث مشروعي `mobile/android/` و`mobile/ios/` معًا.

---

## 2. ربط Firebase لتسجيل الدخول الأصلي بـ Google (مرة واحدة)

> **لماذا مهم؟** تمنع Google تسجيل الدخول داخل WebView العادي (`403 disallowed_useragent`). تم تجهيز التطبيق بالفعل بـ `@capacitor-firebase/authentication` في `js/firebase-sync.js` ليستخدم SDK الأصلي لـ Android وiOS تلقائيًا عند التشغيل كتطبيق.

### أ) لأندرويد (Android)
1. افتح [Firebase Console](https://console.firebase.google.com/project/stone-tesla-ntpdm/settings/general) ← **Add app** ← **Android**.
2. أدخل Package Name: `com.erflow.triage`.
3. أضف بصمة **SHA-1** و**SHA-256** الخاصة بمفتاح التوقيع (Debug أو Google Play App Signing).
4. حمّل ملف `google-services.json` وضعه في:
   ```
   mobile/android/app/google-services.json
   ```
   *(هذا الملف مستثنى من git تلقائيًا لحماية إعدادات المشروع).*

### ب) لآيفون (iOS)
1. في [Firebase Console](https://console.firebase.google.com/project/stone-tesla-ntpdm/settings/general) ← **Add app** ← **Apple (iOS)**.
2. أدخل Bundle ID: `com.erflow.triage`.
3. حمّل ملف `GoogleService-Info.plist` وضعه داخل مجلد:
   ```
   mobile/ios/App/App/GoogleService-Info.plist
   ```
   ثم أضفه داخل Xcode (Add Files to "App" وتأكد من تفعيل Target: `App`).
4. انسخ قيمة `REVERSED_CLIENT_ID` من داخل `GoogleService-Info.plist` وأضفها في Xcode ضمن **Target App → Info → URL Types → URL Schemes**.
5. **مهم جدًا لقبول Apple App Store (الشرط 4.8):** بما أن التطبيق يوفّر تسجيل الدخول عبر Google، تشترط Apple تفعيل **Sign in with Apple** أيضًا:
   - في Xcode: **Signing & Capabilities → + Capability → Sign in with Apple**.
   - في Firebase Console: **Authentication → Sign-in method → Apple → Enable**.

---

## 3. بناء ورفع نسخة أندرويد على Google Play

### أ) إنشاء مفتاح التوقيع (مرة واحدة فقط — احتفظ به بأمان!)
```bash
cd mobile/android
keytool -genkey -v -keystore erflow-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias erflow
```
ثم انسخ `mobile/android/keystore.properties.example` إلى `mobile/android/keystore.properties` وأدخل كلمات المرور.

### ب) إنتاج ملف المتجر الرسمي (`.aab`)
```bash
cd mobile
npm run build:android:aab
```
ستجد الملف الجاهز للرفع على Google Play في:
```
mobile/android/app/build/outputs/bundle/release/app-release.aab
```

### ج) أو البناء بواجهة Android Studio
```bash
cd mobile
npm run open:android
```
ثم في Android Studio: **Build → Generate Signed App Bundle / APK → Android App Bundle (`.aab`)**.

### د) ملفات جاهزة لصفحة المتجر في `mobile/store-assets/`
- أيقونة المتجر (512×512): `mobile/store-assets/google-play-icon-512x512.png`
- بانر المتجر Feature Graphic (1024×500): `mobile/store-assets/google-play-feature-graphic-1024x500.png`
- رابط سياسة الخصوصية: `https://er-flow-triage.cloud.run/privacy.html`

### هـ) ربط روابط QR المباشرة (App Links — اختياري)
بعد رفع أول نسخة لـ Google Play، انسخ بصمة **SHA-256** من **Play Console → Setup → App signing** وضعها في:
`/.well-known/assetlinks.json` ثم أعد نشر الموقع على Cloud Run.

---

## 4. بناء ورفع نسخة آيفون (iOS) على App Store Connect

> بناء ملفات iOS (`.ipa`) ورفعها لـ App Store يتطلب جهاز **Mac** مع **Xcode** وحساب **Apple Developer** (\$99/سنة).

1. على جهاز Mac، ثبّت الحزم وCocoaPods:
   ```bash
   cd mobile
   npm install
   npm run sync:ios
   cd ios/App
   pod install
   ```
2. افتح المشروع في Xcode عبر ملف الـ Workspace (**وليس** `.xcodeproj`):
   ```bash
   open mobile/ios/App/App.xcworkspace
   ```
3. في Xcode ← اختر Target **`App`** ← تبويب **Signing & Capabilities**:
   - اختر فريقك (**Team**).
   - تأكد أن Bundle Identifier هو `com.erflow.triage`.
   - تأكد من إضافة ملف `GoogleService-Info.plist` وإضافة `REVERSED_CLIENT_ID` في URL Types.
4. من القائمة العلوية: **Product → Destination → Any iOS Device (arm64)** ثم **Product → Archive**.
5. بعد اكتمال الأرشفة، اضغط **Distribute App → App Store Connect → Upload** لإرساله إلى TestFlight ثم App Store.

### جاهزية متطلبات Apple المدمجة مسبقًا
- `Info.plist`: يحتوي أوصاف أذونات الكاميرا، الصور، الميكروفون، التعرّف على الصوت (عربي + إنجليزي)، دعم iPad، و`ITSAppUsesNonExemptEncryption = false`.
- `PrivacyInfo.xcprivacy`: ملف بيان الخصوصية الإلزامي من Apple مضاف ومربوط تلقائيًا داخل المشروع.
- `AppIcon`: أيقونة `1024×1024` بصيغة RGB بدون شفافية (`mobile/store-assets/app-store-icon-1024x1024.png`).
- لروابط Universal Links: ضع Apple Team ID الخاص بك داخل `/.well-known/apple-app-site-association`.

---

## 5. قائمة مراجعة مهمّة قبل الإرسال للمتجرين (لتجنب الرفض)

1. **حساب تجريبي للمراجعين (Reviewer Demo Account):**
   بما أن الدخول بدعوة فقط، أضف بريدًا تجريبيًا في لوحة الأدمن داخل التطبيق بمدة صالحة، وزوّد مراجعي Google Play وApple ببيانات الدخول في خانة *App Access / Review Notes*.
2. **سياسة الدفع والاشتراكات:**
   - في مرحلة التجربة الحالية (حسابات بدعوة فقط): لا تذكر أسعارًا أو روابط دفع خارجية (واتساب/تحويل) داخل التطبيق عند الرفع للمتجرين.
   - في المرحلة المدفوعة لاحقًا: يُربط الاشتراك التلقائي عبر **Google Play Billing** و**Apple In-App Purchase (StoreKit)** (أو عبر RevenueCat).
3. **إقرار التطبيقات الصحية:**
   اختر فئة **Medical** أو **Healthcare & Fitness** (أداة مساعدة لتنظيم سير عمل الأطباء — Clinical Workflow Aid وليست جهازًا طبيًا تشخيصيًا)، واستخدم رابط `https://er-flow-triage.cloud.run/privacy.html`.
4. **اختبار Google Play المغلق (للحسابات الفردية الجديدة):**
   يتطلب Google Play اختبارًا مغلقًا بمشاركة **12 مختبرًا لمدة 14 يومًا متواصلة** قبل تفعيل النشر العام (Production).

---

## 6. البناء التلقائي عبر GitHub Actions (`.apk` و `.aab` بدون Android Studio)

تم إعداد ملف [`.github/workflows/android-build.yml`](../.github/workflows/android-build.yml) ليبني نسخة أندرويد تلقائيًا مع كل تحديث على فرع `main` (أو يدويًا من تبويب **Actions → Build Android APK & Play Store AAB → Run workflow**).

### ماذا يولّد تلقائيًا؟
- **دائمًا (بدون أي إعدادات إضافية):** يولّد ملف `ER-Flow-Triage-debug.apk` يمكنك تحميله من قسم **Artifacts** في صفحة التشغيل لتجربته على جوال أندرويد.
- **عند إضافة الأسرار (Secrets) في GitHub:** يولّد أيضًا ملف المتجر الرسمي الموقّع **`ER-Flow-Triage-play-store.aab`** جاهزًا للرفع المباشر على Google Play Console!

### الأسرار الاختيارية في GitHub (`Settings → Secrets and variables → Actions → New repository secret`)
| اسم السر (Secret) | القيمة المطلوبة |
|---|---|
| `ANDROID_GOOGLE_SERVICES_JSON` | محتوى ملف `google-services.json` (نص JSON مباشرة أو Base64) |
| `ANDROID_KEYSTORE_BASE64` | ملف مفتاح التوقيع `erflow-upload.jks` محوّل إلى Base64 عبر `base64 -w 0 erflow-upload.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور الـ Keystore |
| `ANDROID_KEY_ALIAS` | اسم الـ Alias (مثل `erflow`) |
| `ANDROID_KEY_PASSWORD` | كلمة مرور المفتاح (Key Password) |

