# Cẩm Nang Phát Hành CH Play — Linh Tiễn Đột Phá

Tài liệu vận hành từng bước trên Windows để xuất mô hình 3D Blender, render video/đồ họa Remotion, đóng gói `.aab` qua Capacitor, cấu hình AdMob an toàn, vượt qua giai đoạn Closed Testing **12 testers × 14 ngày liên tục** và tái sử dụng kiến trúc cho Game #2.

> **Thông số định danh dự án (`capacitor.config.ts`):**
> - **App ID (Package Name):** `com.jadeglide.arrowpuzzle`
> - **Global Store Title (EN):** `Jade Glide: Arrow Puzzle` (VI: `Linh Tiễn Đột Phá`)
> - **App Name (`capacitor.config.ts`):** `Jade Glide` *(Store EN: `Jade Glide: Arrow Puzzle`, VI: `Linh Tiễn Đột Phá`)*
> - **Web Output Directory (`webDir`):** `dist`

---

## 1. Cài Đặt Môi Trường Windows (JDK 17 + Android SDK + `ANDROID_HOME`)

### 1.1 Cài đặt Node.js 20+ & JDK 17
Capacitor 6 và Android Gradle Plugin yêu cầu **JDK 17** (khuyến nghị Eclipse Temurin 17):

```powershell
winget install OpenJS.NodeJS.LTS
winget install EclipseAdoptium.Temurin.17.JDK
```

Kiểm tra lại trong PowerShell mới:

```powershell
node -v
java -version
```

### 1.2 Cài đặt Android Studio & Android SDK Command-Line Tools
1. Tải và cài đặt **Android Studio** (hoặc cài qua `winget install Google.AndroidStudio`).
2. Mở **Android Studio → Settings → Languages & Frameworks → Android SDK**:
   - Tab **SDK Platforms**: chọn **Android 14 (API 34)** và **Android 15 (API 35)** (Google Play yêu cầu `targetSdk` mới nhất theo chính sách năm hiện hành).
   - Tab **SDK Tools**: tích chọn:
     - `Android SDK Build-Tools`
     - `Android SDK Command-line Tools (latest)`
     - `Android SDK Platform-Tools`

### 1.3 Thiết lập biến môi trường `ANDROID_HOME` & `JAVA_HOME`
Chạy PowerShell hoặc cấu hình trong **System Environment Variables**:

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
# Thêm platform-tools và cmdline-tools vào User PATH nếu chưa có
```

Đảm bảo `PATH` của User có:
- `%LOCALAPPDATA%\Android\Sdk\platform-tools`
- `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin`

Kiểm tra nhanh trong PowerShell mới:

```powershell
$env:ANDROID_HOME
adb --version
```

---

## 2. Xuất Mô Hình 3D `.glb` Bằng Blender (Headless)

Script `tools/blender/generate_assets.py` tạo 7 mesh PBR chuẩn Celadon Porcelain (`TileBase`, `ArrowGlyph`, `IceShell`, `SpinnerRing`, `KeyGlyph`, `SealBlock`, `RealmEmblem`) mà không dùng nén Draco để Three.js `GLTFLoader` nạp trực tiếp không cần thêm WASM decoder.

### 2.1 Cài đặt Blender trên Windows

```powershell
winget install BlenderFoundation.Blender
```

Nếu lệnh `blender` chưa nhận trong `PATH`, thêm đường dẫn cài đặt (ví dụ `C:\Program Files\Blender Foundation\Blender 4.x`) vào `PATH` hoặc gọi trực tiếp đường dẫn đầy đủ tới `blender.exe`.

### 2.2 Chạy lệnh xuất `.glb` không giao diện (Headless)
Từ thư mục gốc repo:

```powershell
blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb
```

Kiểm tra kết quả:
- File `public/models/linh-tien-pack.glb` được tạo ra và tự động được Vite copy vào `dist/models/linh-tien-pack.glb` khi build.
- Nếu không có file `.glb`, `src/game/assetLoader.ts` sẽ tự động fallback sang procedural geometries tương đương.

---

## 3. Render Video Marketing & Đồ Họa CH Play Bằng Remotion (`studio/`)

Thư mục `studio/` là một workspace Remotion **hoàn toàn cô lập** khỏi `package.json` gốc và `dist/` của game, đảm bảo không làm phình dung lượng file `.aab`.

### 3.1 Yêu cầu FFmpeg cục bộ
Remotion CLI tự động sử dụng binary FFmpeg tích hợp sẵn hoặc FFmpeg trong hệ thống. Nếu muốn cài thêm FFmpeg cục bộ trên Windows:

```powershell
winget install Gyan.FFmpeg
```

### 3.2 Cài đặt & kiểm tra TypeScript trong `studio/`

```powershell
npm --prefix studio install
npm --prefix studio run typecheck
```

Xem trước tương tác trên trình duyệt (tùy chọn):

```powershell
npm --prefix studio run studio
```

### 3.3 Render 4 tài nguyên chuẩn CH Play & Social
Tất cả file đầu ra được lưu vào `studio/out/` (đã được ignore khỏi Git):

```powershell
# 1. App Icon 512x512 (CH Play Store Icon)
npm --prefix studio run render:icon

# 2. Feature Graphic 1024x500 (CH Play Store Banner)
npm --prefix studio run render:feature

# 3. Trailer dọc 9:16 (1080x1920, 30fps, 15s cho TikTok / Reels / Shorts)
npm --prefix studio run render:trailer

# 4. Promo ngang 16:9 (1920x1080, 30fps, 15s cho CH Play Store Video)
npm --prefix studio run render:promo
```

Kết quả đầu ra tương ứng:
- `studio/out/app-icon-512.png`
- `studio/out/feature-graphic-1024x500.png`
- `studio/out/trailer-9x16.mp4`
- `studio/out/promo-16x9.mp4`

---

## 4. Build Capacitor Android & Ký `.aab` (`bundleRelease`)

### 4.1 Build Web Bundle & Đồng Bộ Sang Android

```powershell
# 1. Kiểm tra test + TypeScript + build Vite -> dist/
npm test
npm run build

# 2. Khởi tạo project Android (chỉ chạy 1 lần đầu tiên)
npx cap add android

# 3. Đồng bộ dist/ và plugins Capacitor sang android/ (chạy mỗi lần sửa code/assets)
npx cap sync android
```

> Lưu ý: Không để thư mục `studio/` hay `tools/` lọt vào `webDir` (`dist/`). Kiểm tra nhanh `dist/` chỉ chứa bundle game, assets `public/`, và `index.html`.

### 4.2 Tạo Keystore `.jks` & Cảnh Báo Sao Lưu
Chạy `keytool` (có sẵn trong JDK 17) ở một thư mục an toàn **bên ngoài repo git**:

```powershell
keytool -genkey -v -keystore C:\Keys\linh-tien-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias linh-tien-key
```

> **CẢNH BÁO QUAN TRỌNG:**
> - **Tuyệt đối không commit** file `.jks` hoặc mật khẩu keystore lên Git!
> - Sao lưu file `.jks` và mật khẩu vào ít nhất 2 nơi an toàn (password manager + ổ lưu trữ offline). Nếu mất upload keystore và chưa cấu hình khôi phục với Google Play, bạn sẽ không thể phát hành bản cập nhật mới cho `com.jadeglide.arrowpuzzle`.
> - Luôn bật **Play App Signing** trên Google Play Console khi tạo app lần đầu.

### 4.3 Cấu hình ký Gradle & Build `app-release.aab`
1. Tạo `android/keystore.properties` (thêm vào `.gitignore` nếu chưa ignore):
   ```properties
   storeFile=C:\\Keys\\linh-tien-release.jks
   storePassword=MAT_KHAU_STORE
   keyAlias=linh-tien-key
   keyPassword=MAT_KHAU_KEY
   ```
2. Cấu hình `signingConfigs.release` trong `android/app/build.gradle` để đọc từ `keystore.properties`, tăng `versionCode` (số nguyên tăng dần: `1`, `2`, `3`...) và `versionName` (`"1.0.0"`, `"1.0.1"`...).
3. Chạy Gradle build `.aab`:

```powershell
Set-Location android
.\gradlew.bat bundleRelease
Set-Location ..
```

File thành phẩm để upload lên Google Play Console:
- `android/app/build/outputs/bundle/release/app-release.aab`

---

## 5. Checklist Vượt Duyệt Google AdMob & Play Console (2025–2026)

Để bản build gắn **Google AdMob** + **GPGS v2** vượt duyệt Google Play ngay vòng đầu (tránh từ chối tự động vì sai Data Safety / thiếu `AD_ID`) và không bị khóa doanh thu bởi Invalid Traffic (IVT), thực hiện đầy đủ **6 bước bắt buộc** dưới đây.

### 5.1 Khai báo `AD_ID` & AdMob App ID trong `AndroidManifest.xml`
Mở `android/app/src/main/AndroidManifest.xml` sau khi chạy `npx cap add android`:

1. **Bên trong `<manifest ...>` (ngay trên thẻ `<application>`):** bắt buộc khai báo quyền `AD_ID` cho Android 13+ (API 33+):
   ```xml
   <uses-permission android:name="com.google.android.gms.permission.AD_ID" />
   ```
2. **Bên trong `<application ...>`:** khai báo AdMob App ID thật của `Linh Tiễn Đột Phá` (và GPGS App ID nếu bật Google Play Games Services v2):
   ```xml
   <meta-data
       android:name="com.google.android.gms.ads.APPLICATION_ID"
       android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY" />

   <!-- Tùy chọn khi kích hoạt Google Play Games Services v2 (GPGS) -->
   <meta-data
       android:name="com.google.android.gms.games.APP_ID"
       android:value="@string/game_services_project_id" />
   ```

> **Cảnh báo crash lúc khởi động:** Nếu thiếu thẻ `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" .../>`, SDK `@capacitor-community/admob` sẽ làm ứng dụng **văng ngay khi mở (VerifyError / IllegalStateException)** trên thiết bị Android thật. Khi dev/test trước khi có App ID thật, dùng App ID test chính thức của Google: `ca-app-pub-3940256099942544~3347511713`.

### 5.2 Khai báo Play Console → App Content (Chống Lý Do Từ Chối #1)
Trong **Google Play Console → Policy and programmes → App content**, khai báo khớp 100% với hành vi thực tế của SDK AdMob & `src/core/ads/AdService.ts`:

| Mục trên Play Console | Giá trị phải chọn chính xác | Ghi chú kiểm tra |
| --- | --- | --- |
| **Advertising ID** | Chọn **Yes** → tích:<br/>- `Advertising or marketing`<br/>- `Analytics`<br/>- `Fraud prevention, security, and compliance` (nếu có) | Khớp với `<uses-permission android:name="com.google.android.gms.permission.AD_ID"/>` và Google AdMob SDK. |
| **Data Safety** (Tránh lỗi từ chối #1) | - **Collect or share data?** → **Yes**<br/>- **Encrypted in transit?** → **Yes** (HTTPS/TLS)<br/>- **User deletion request?** → **No** (không có tài khoản/server riêng)<br/>- **Data types (Collected & Shared bởi Google AdMob SDK):**<br/>  1. `Location → Approximate location` (Advertising, Analytics, Fraud prevention)<br/>  2. `App activity → App interactions` (Ad impressions/clicks, Analytics)<br/>  3. `App info and performance → Crash logs` & `Diagnostics`<br/>  4. `Device or other IDs → Device or other IDs` (Advertising ID) | **Lỗi phổ biến #1:** Chọn *"No, this app doesn't collect or share user data"* trong khi nhúng SDK AdMob khiến bot Google Play tự động từ chối ngay lập tức. Toàn bộ tiến trình game (`localStorage`) chỉ lưu cục bộ trên máy, không gửi về server riêng. |
| **Target Audience and Content** | Chọn nhóm tuổi **13–15, 16–17, 18+** (`General Audience 13+`). **KHÔNG** chọn nhóm dưới 13 tuổi. | Khớp với `AdService.ts` (`tagForChildDirectedTreatment: false`, `tagForUnderAgeOfConsent: false`, `maxAdContentRating: MaxAdContentRating.Teen`). |
| **Privacy Policy URL** | `https://tnvippro092.github.io/jade-glide/privacy-policy.html` | Bật GitHub Pages cho repo (nhớ thay email hỗ trợ thật trong `docs/privacy-policy.html` trước khi publish). |

### 5.3 UMP GDPR/EEA Consent & `app-ads.txt` trên GitHub Pages
1. **Bật Google UMP Consent (EEA / UK / Thụy Sĩ):**
   - Vào **AdMob → Privacy & messaging → European regulations (GDPR)** → bấm **Create message** → chọn app `Jade Glide: Arrow Puzzle` → bật tùy chọn **Consent (Manage options)** và **Publish**.
   - Code khởi động trong `src/main.ts` gọi sẵn `await session.ads.requestConsentIfNeeded()` (`AdMob.requestConsentInfo` + `AdMob.showConsentForm`) trước khi `showBanner()`.
   - Khuyến nghị bật thêm mục **US state regulations** trong *Privacy & messaging* nếu phát hành tại Mỹ.
2. **Thiết lập `app-ads.txt` trên GitHub Pages:**
   - Trong **AdMob → Apps → View all apps → app-ads.txt**, copy chính xác dòng định danh publisher:
     ```text
     google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
     ```
   - Đặt file `app-ads.txt` tại đường dẫn GitHub Pages của dự án (`https://tnvippro092.github.io/jade-glide/app-ads.txt`) và đặt **Developer Website** trong *Play Console → Store listing* là `https://tnvippro092.github.io/jade-glide`.
   - *Lưu ý chuẩn IAB cho GitHub Pages:* Crawler của AdMob kiểm tra domain gốc (`https://tnvippro092.github.io/app-ads.txt`) nếu URL Developer Website là subdomain `tnvippro092.github.io`. Hãy đồng thời xuất bản một bản `app-ads.txt` tại repo gốc `tnvippro092.github.io` (`https://tnvippro092.github.io/app-ads.txt`) để AdMob xác minh `Verified` 100% và giữ eCPM tối đa.

### 5.4 Phòng Chống Invalid Traffic (IVT) & Đăng Ký Test Device
Trong `src/core/ads/AdService.ts`, mặc định ứng dụng dùng `GOOGLE_TEST_AD_UNITS`:
- Banner test: `ca-app-pub-3940256099942544/6300978111`
- Interstitial test: `ca-app-pub-3940256099942544/1033173712`
- Rewarded test: `ca-app-pub-3940256099942544/5224354917`

**Quy tắc bắt buộc để không bị giới hạn / khóa tài khoản AdMob:**
1. **Dev, QA, Emulator & Closed Testing nội bộ:** luôn giữ nguyên `GOOGLE_TEST_AD_UNITS` (không truyền biến môi trường `VITE_ADMOB_*`) cho tới khi chốt build Release thật.
2. **Đăng ký Test Device trên AdMob:** trên điện thoại Android thật của bạn, vào *Cài đặt → Google → Quảng cáo (Ads)* lấy **Advertising ID (AAID)**, rồi thêm vào **AdMob → Settings → Test devices** trước khi cài bản Release.
3. **Tuyệt đối không tự click/xem quảng cáo thật** trên máy cá nhân, máy người thân cùng Wi-Fi, hoặc kêu gọi tester "bấm quảng cáo ủng hộ".
4. **Chỉ truyền Production Ad Unit IDs lúc build `.aab` phát hành** qua biến môi trường Vite (đã nối sẵn trong `src/main.ts`):
   ```powershell
   $env:VITE_ADMOB_BANNER_ID="ca-app-pub-XXXXXXXXXXXXXXXX/1111111111"
   $env:VITE_ADMOB_INTERSTITIAL_ID="ca-app-pub-XXXXXXXXXXXXXXXX/2222222222"
   $env:VITE_ADMOB_REWARDED_ID="ca-app-pub-XXXXXXXXXXXXXXXX/3333333333"
   npm run build
   npx cap sync android
   ```
5. Giữ nguyên luật chống spam đã cài trong `AdService.ts`: miễn quảng cáo xen kẽ Ải 1–4, tối đa 1 Interstitial mỗi ≥ 3 màn và ≥ 90 giây, cấm Interstitial ở màn Độ Kiếp / Boss Finale, và vùng đệm tối thiểu `18px` (`>= 16dp`) phía trên Banner 50dp.

### 5.5 Cấu Hình Bảng Xếp Hạng Google Play Games Services (GPGS v2)
`src/core/leaderboard/PlayGamesAdapter.ts` triển khai sẵn kiến trúc 2 tầng: **Thiên Bảng Tuần Offline-First** (`src/game/leaderboard.ts`, chạy mượt ngay cả khi mất mạng) và cầu nối **GPGS v2** cho Android thật.

1. **Tạo dự án & liên kết OAuth trong Play Console:**
   - Vào **Play Console → Play Games Services → Setup and management → Configuration**.
   - Chọn **No, my game doesn't use Google APIs** (tạo dự án Play Games mới cho `com.jadeglide.arrowpuzzle`).
   - Thêm 2 **Credentials (Android OAuth 2.0 Client ID)**: 1 cho **App signing key SHA-1** (lấy từ *Release → Setup → App integrity*) và 1 cho **Upload/Debug key SHA-1** để test local.
   - Ghi lại **Project ID** (dãy số 12 chữ số) gán vào `android/app/src/main/res/values/strings.xml` (`game_services_project_id`) và thẻ `com.google.android.gms.games.APP_ID` trong `AndroidManifest.xml`.
2. **Tạo 5 Leaderboards khớp với 5 hạng `LEAGUE_TIERS` (`0..4`):**
   Vào **Play Games Services → Setup and management → Leaderboards → Create leaderboard** (Score format: **Numeric**, Ordering: **Larger is better**):
   - Tier `0`: `Phàm Nhân Bảng / Mortal League` → `VITE_GPGS_LEADERBOARD_TIER_0`
   - Tier `1`: `Linh Bảng / Spirit League` → `VITE_GPGS_LEADERBOARD_TIER_1`
   - Tier `2`: `Địa Bảng / Earth League` → `VITE_GPGS_LEADERBOARD_TIER_2`
   - Tier `3`: `Thiên Bảng / Heaven League` → `VITE_GPGS_LEADERBOARD_TIER_3`
   - Tier `4`: `Tiên Đế Bảng / Immortal League` → `VITE_GPGS_LEADERBOARD_TIER_4`
3. **Truyền 5 Leaderboard ID (`CgkI...`) khi build & gắn plugin native:**
   - `PlayGamesAdapter.ts` tự đọc 5 biến `VITE_GPGS_LEADERBOARD_TIER_0..4` vào `GPGS_LEADERBOARD_IDS`.
   - Ở lớp Capacitor Android native, đăng ký plugin `PlayGamesServices` triển khai đúng interface `PlayGamesPluginBridge` (`submitScore({ leaderboardId, score })` và `showLeaderboard({ leaderboardId })`).
   - Thêm email tester vào **Play Games Services → Setup and management → Testers** trước khi Publish cấu hình GPGS.

---

## 6. Playbook 12 Testers × 14 Ngày Liên Tục (Google Play Closed Testing)

Tài khoản cá nhân mới trên Google Play Console bắt buộc vượt qua **Closed Testing tối thiểu 12 tester opt-in liên tục trong 14 ngày** trước khi được nộp đơn mở khóa **Production Access**.

### 6.1 Chuẩn bị & tuyển **15–20 tester dự phòng** (tránh tụt dưới 12)
- Tuyệt đối không dừng ở con số đúng 12 người: nếu 1 người gỡ cài đặt hoặc đổi tài khoản Google trong 14 ngày, đồng hồ có thể bị gián đoạn hoặc bị đánh giá thiếu tương tác thực.
- Tạo một **Google Group** hoặc danh sách **15–20 email Gmail thật** (bạn bè, đồng nghiệp, cộng đồng tester Android uy tín).
- Gửi link **Opt-in URL** từ *Play Console → Testing → Closed testing → Testers* và hướng dẫn từng người:
  1. Bấm link opt-in bằng đúng tài khoản Gmail đã thêm.
  2. Tải bản cài đặt từ Google Play về máy thật.
  3. **Mẹo tương tác thật (2025–2026):** không để tester chỉ cài rồi bỏ đó ở Ngày 1! Nhờ họ mở chơi **3–5 phút mỗi 2–3 ngày** (vượt Ải 1–10, thử Màn Trảm Yêu Boss ở Ải 10, Thử Thách Hằng Ngày, Thiên Bảng và Rewarded Ad test) và giữ app cài đặt liên tục suốt 14 ngày.

### 6.2 Đẩy **1–2 bản cập nhật thật** trong 14 ngày
Google đánh giá rất cao những app có vòng lặp phản hồi thật trong Closed Testing:
- **Ngày 1–3:** Phát hành `versionCode 1` (`1.0.0-rc1`), thu thập phản hồi về độ mượt 3D, cỡ chữ trên màn hình `360px`, độ khó Ải 5–10 và Boss Ải 10.
- **Ngày 5–8:** Đẩy **Bản cập nhật #1** (`versionCode 2`, `1.0.0-rc2`) với release notes rõ ràng (ví dụ: tinh chỉnh thanh Sinh Lực Tâm Ma Yêu Thú, cân bằng điểm Thiên Bảng Tuần, tối ưu thời gian nạp model `.glb`).
- **Ngày 10–12:** Đẩy **Bản cập nhật #2** (`versionCode 3`, `1.0.0-rc3`) hoàn thiện UMP consent, âm thanh Phi Kiếm / Lôi Trụ và bản dịch VI/EN.

### 6.3 Mẹo trả lời Production Access Questionnaire (sau khi đủ 14 ngày)
Khi nút **Apply for production** mở khóa, viết câu trả lời ngắn gọn, cụ thể, không chung chung:
1. **Cách bạn tuyển tester & mức độ tương tác:** Nêu rõ số lượng tester thực tế (15–20 người), thiết bị Android đa dạng (màn hình nhỏ `360dp` đến máy lớn), thời gian kiểm thử 14 ngày liên tục và tần suất mở app nhiều lần mỗi tuần.
2. **Phản hồi đã nhận được:** Liệt kê 2–3 góp ý cụ thể từ tester (ví dụ: bố cục 3 nút dưới màn Tiên Đồ trên máy màn hình hẹp, tốc độ bay Phi Kiếm & nút bỏ qua hoạt cảnh Boss 1.8s, hướng dẫn ở các màn đầu).
3. **Thay đổi đã thực hiện trước khi lên Production:** Trình bày rõ các bản vá đã đưa vào `versionCode 2` / `versionCode 3` để xử lý những góp ý đó và xác nhận 0 crash / ANR trên Android Vitals.

---

## 7. Checklist Tái Sử Dụng "Game Factory" Cho Game #2

Kiến trúc repo được tách rõ phần lõi dùng lại (`src/core/`, `tools/blender/`, `studio/`) và phần luật chơi riêng (`src/game/`, `src/ui/`). Để dựng **Game #2** trong vài ngày:

- [ ] **1. Clone bộ lõi `src/core/` (không cần viết lại):**
  - `src/core/ads/AdService.ts` (pacing interstitial, rewarded placements, UMP consent 13+)
  - `src/core/audio/AudioEngine.ts` (Web Audio procedural sound effects, không cần tải file MP3 nặng)
  - `src/core/haptics/HapticsService.ts` (Capacitor Haptics bridge + web fallback)
  - `src/core/i18n/i18n.ts` (khung song ngữ VI/EN)
  - `src/core/storage/StorageService.ts` (đổi `PROGRESS_STORAGE_KEY` cho game mới)
- [ ] **2. Tùy biến `tools/blender/`:**
  - Cập nhật `tools/blender/generate_assets.py` với bộ mesh/palette của Game #2 và xuất lại `public/models/<game2>-pack.glb`.
- [ ] **3. Tùy biến `studio/` (Remotion):**
  - Đổi palette tokens, tiêu đề, và minh họa trong `studio/src/CeladonKit.tsx` để render trọn bộ `app-icon-512.png`, `feature-graphic-1024x500.png`, `trailer-9x16.mp4`, `promo-16x9.mp4` trong 1 buổi.
- [ ] **4. Thay thế phần gameplay `src/game/` & giao diện `src/ui/`:**
  - Viết luật chơi + generator + solver mới kèm Vitest unit tests (`npm test`).
- [ ] **5. Cập nhật định danh phát hành:**
  - Sửa `capacitor.config.ts` (`appId`, `appName`), cập nhật `docs/privacy-policy.html` cho app mới, tạo AdMob App ID & Ad Units mới, và chạy lại quy trình Section 4–6.
