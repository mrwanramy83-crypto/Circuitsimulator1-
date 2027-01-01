# دليل بناء تطبيق **مارو لاب (Maro Lab)** المستقل

هذا المشروع جاهز تماماً للتحويل إلى برنامج مستقل للكمبيوتر (**Windows `.exe` / macOS `.dmg` / Linux `.AppImage`**) أو تطبيق موبايل (**Android `.apk`**).

---

## 1) برنامج كمبيوتر مستقل (Windows / macOS / Linux) — Electron

افتح مجلد المشروع في Terminal على جهازك ونفّذ الأوامر التالية بالترتيب:

```bash
npm install
npm install -D electron electron-builder
npm run build
npx electron-builder
```

ستجد ملفات التثبيت النهائية داخل مجلد `release/`:
- **Windows:** ملف تثبيت `Maro Lab Setup x.x.x.exe` ونسخة محمولة `Maro Lab x.x.x.exe`
- **macOS:** ملف `Maro Lab-x.x.x.dmg`
- **Linux:** ملف `Maro Lab-x.x.x.AppImage`

لتشغيل البرنامج محلياً للتجربة قبل التصدير:

```bash
npm run build
npx electron electron/main.cjs
```

---

## 2) تطبيق أندرويد مستقل (`.apk`) — Capacitor

```bash
npm install
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

من داخل **Android Studio** اضغط: `Build → Build Bundle(s) / APK(s) → Build APK(s)`.
