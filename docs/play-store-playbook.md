# Cẩm Nang Phát Hành CH Play — Linh Tiễn Đột Phá

Tài liệu vận hành từng bước trên Windows để xuất mô hình 3D Blender, render video/đồ họa Remotion, đóng gói `.aab` qua Capacitor, cấu hình AdMob an toàn, vượt qua giai đoạn Closed Testing **12 testers × 14 ngày liên tục** và tái sử dụng kiến trúc cho Game #2.

> **Thông số định danh dự án (`capacitor.config.ts`):**
> - **App ID (Package Name):** `com.jadeglide.arrowpuzzle`
> - **Global Store Title (EN):** `Jade Glide: Arrow Puzzle` (VI: `Linh Tiễn Đột Phá`)
> - **App Name:** `Linh Tiễn Đột Phá`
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

## 5. Cấu Hình Google AdMob & Chính Sách 13+ (General Audience)

### 5.1 Khai báo AdMob App ID trong `AndroidManifest.xml`
Trong `android/app/src/main/AndroidManifest.xml`, bên trong thẻ `<application ...>`, thêm:

```xml
<meta-data
    android:name="com.google.android.gms.ads.APPLICATION_ID"
    android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY" />
```

- Khi thử nghiệm nội bộ trước khi có App ID thật, có thể dùng App ID test chính thức của Google: `ca-app-pub-3940256099942544~3347511713`.
- Trước khi phát hành bản chính thức, thay bằng **AdMob App ID thật** của `Linh Tiễn Đột Phá`.

### 5.2 Quy tắc chuyển từ `GOOGLE_TEST_AD_UNITS` sang Production IDs
Trong `src/core/ads/AdService.ts`, mặc định ứng dụng dùng `GOOGLE_TEST_AD_UNITS`:
- Banner test: `ca-app-pub-3940256099942544/6300978111`
- Interstitial test: `ca-app-pub-3940256099942544/1033173712`
- Rewarded test: `ca-app-pub-3940256099942544/5224354917`

**Quy trình an toàn:**
1. Toàn bộ quá trình dev, test trên emulator, và kiểm thử giao diện **bắt buộc giữ nguyên `GOOGLE_TEST_AD_UNITS`**.
2. **CHỈ truyền Production Ad Unit IDs** qua `AdServiceOptions.adUnits` (ví dụ từ biến môi trường Vite `VITE_ADMOB_BANNER_ID`, `VITE_ADMOB_INTERSTITIAL_ID`, `VITE_ADMOB_REWARDED_ID` lúc build bản Release) khi đóng gói `.aab` phát hành thật.
3. Không bao giờ tự bấm xem/click quảng cáo thật trên thiết bị của mình để tránh vi phạm chính sách Invalid Traffic của AdMob.

### 5.3 `app-ads.txt`
1. Lấy dòng khai báo publisher từ **AdMob → Apps → View all apps → app-ads.txt**:
   ```text
   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
   ```
2. Đặt file `app-ads.txt` ở thư mục gốc website developer (ví dụ GitHub Pages tại `https://<domain>/app-ads.txt`) — URL domain này phải trùng với **Developer Website** khai báo trong Store Listing của Google Play Console.

### 5.4 UMP Consent & Định Vị General Audience `13+`
`src/core/ads/AdService.ts` đã cấu hình sẵn:
- `tagForChildDirectedTreatment: false`
- `tagForUnderAgeOfConsent: false`
- `maxAdContentRating: MaxAdContentRating.Teen`
- `requestConsentIfNeeded()` gọi Google UMP (`AdMob.requestConsentInfo` + `AdMob.showConsentForm`) ngay khi khởi động (`src/main.ts`).

Trên Google Play Console:
- **Target audience and content:** chọn nhóm tuổi từ **13 tuổi trở lên** (`13-15`, `16-17`, `18+`), **KHÔNG** chọn nhóm dưới 13 tuổi (tránh rơi vào phạm vi Google Play Families Policy nếu không chủ đích làm app thiếu nhi).
- **Data safety:** khai báo có sử dụng SDK bên thứ 3 (Google AdMob) thu thập Device IDs / Advertising ID phục vụ quảng cáo & phòng chống gian lận; dữ liệu tiến trình chơi lưu cục bộ trên máy.
- **Privacy Policy URL:** trỏ tới trang `docs/privacy-policy.html` đã host lên GitHub Pages.

---

## 6. Playbook 12 Testers × 14 Ngày Liên Tục (Google Play Closed Testing)

Tài khoản cá nhân mới trên Google Play Console bắt buộc vượt qua **Closed Testing tối thiểu 12 tester opt-in liên tục trong 14 ngày** trước khi được nộp đơn mở khóa **Production Access**.

### 6.1 Chuẩn bị & tuyển **15–20 tester dự phòng**
- Tuyệt đối không dừng ở con số đúng 12 người: nếu 1 người gỡ cài đặt hoặc đổi tài khoản Google trong 14 ngày, đồng hồ có thể bị gián đoạn hoặc bị đánh giá thiếu độ tin cậy.
- Tạo một **Google Group** hoặc danh sách **15–20 email Gmail thật** (bạn bè, đồng nghiệp, cộng đồng tester Android uy tín).
- Gửi link **Opt-in URL** từ *Play Console → Testing → Closed testing → Testers* và hướng dẫn từng người:
  1. Bấm link opt-in bằng đúng tài khoản Gmail đã thêm.
  2. Tải bản cài đặt từ Google Play về máy thật.
  3. Mở app chơi qua ít nhất vài màn đầu (Ải 1–5) và giữ app cài đặt liên tục suốt 14 ngày.

### 6.2 Đẩy **1–2 bản cập nhật thật** trong 14 ngày
Google đánh giá cao những app có vòng lặp phản hồi thật trong Closed Testing:
- **Ngày 1–3:** Phát hành `versionCode 1` (`1.0.0-rc1`), thu thập phản hồi về độ mượt 3D, cỡ chữ trên màn hình nhỏ, độ khó Ải 5–10.
- **Ngày 5–8:** Đẩy **Bản cập nhật #1** (`versionCode 2`, `1.0.0-rc2`) với release notes rõ ràng (ví dụ: tinh chỉnh độ sáng ngọc bích, tối ưu thời gian tải mô hình, sửa lỗi layout).
- **Ngày 10–12:** Nếu có góp ý mới hoặc tinh chỉnh thêm AdMob UMP / âm thanh, đẩy **Bản cập nhật #2** (`versionCode 3`).

### 6.3 Mẹo trả lời Production Access Questionnaire (sau khi đủ 14 ngày)
Khi nút **Apply for production** mở khóa, viết câu trả lời ngắn gọn, cụ thể, không chung chung:
1. **Cách bạn tuyển tester & mức độ tương tác:** Nêu rõ số lượng tester thực tế (15–20 người), thiết bị Android đa dạng (màn hình nhỏ/lớn), và thời gian kiểm thử 14 ngày liên tục.
2. **Phản hồi đã nhận được:** Liệt kê 2–3 góp ý cụ thể từ tester (ví dụ: tốc độ bay của Linh Tiễn, vị trí nút Hồi Niệm/Thiên Nhãn, hướng dẫn ở các màn đầu).
3. **Thay đổi đã thực hiện trước khi lên Production:** Trình bày rõ các bản vá đã đưa vào `versionCode 2` / `versionCode 3` để xử lý những góp ý đó và xác nhận không còn crash hay lỗi nghiêm trọng trên Android Vitals.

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
