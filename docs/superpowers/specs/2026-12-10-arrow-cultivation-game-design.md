# Thiết Kế Game & Quy Trình Xuất Bản CH Play: **Linh Tiễn Đột Phá (Spirit Arrow Ascension)**

- **Ngày tạo:** 2026-12-10
- **Phạm vi dự án:** Full Project — Game đầu tiên + Template quy trình "nhà máy game" tái sử dụng cho CH Play
- **Trạng thái:** Draft (Chờ duyệt trước khi lập kế hoạch thực thi)

---

## 1. Mục Tiêu Cốt Lõi & Lý Do Thực Hiện (Intent & Why)

Xây dựng một game mobile chơi ngắn (**30–60 giây/màn**), dễ nghiện, có hệ thống **phân cấp level + huy hiệu thăng cấp theo phong cách Tu Tiên** và phản hồi hình ảnh/âm thanh/khuyến khích cực kỳ "sướng tay" để:
1. Phát hành lên **Google Play (CH Play)** hoàn toàn **an toàn bản quyền (100% tài nguyên tự sinh / procedural & gốc)**.
2. Kiếm doanh thu bền vững qua **quảng cáo AdMob** (trọng tâm là Rewarded Video tự nhiên + Interstitial giới hạn thông minh).
3. Đóng gói luôn thành một **quy trình & bộ khung kỹ thuật chuẩn** để người làm game 1 mình có thể nhân bản sang game thứ 2, thứ 3 nhanh chóng.

### Mục tiêu (Goals)
- **Vòng chơi siêu cuốn ngay 5 giây đầu:** Mở app → bấm ngay vào khối mũi tên → nghe tiếng chuông/pha lê giòn tan + hiệu ứng hạt sáng + combo tăng tốc, không cần đọc hướng dẫn dài dòng.
- **Tiến trình Tu Tiên gây nghiện:** Người chơi tích lũy **Linh Khí (Qi/XP)** từ mỗi nước đi, Combo, Toàn Mỹ và Daily Challenge để đầy thanh Tụ Linh → kích hoạt **Màn Độ Kiếp / Đột Phá Cảnh Giới** nhằm mở khóa **Huy hiệu Cảnh giới phát sáng (Realm Badges)** và **Theme bàn chơi mới**.
- **Khuyến khích tích cực theo độ chính xác:** Đi đúng liên tiếp (Combo) và qua màn không mất tim (Toàn Mỹ / Perfect) tạo ra hiệu ứng hào quang, lời khen nổi, âm thanh thăng hoa theo thang ngũ cung và thưởng thêm Linh Khí.
- **Chạy mượt 60 FPS & siêu nhẹ (< 15 MB):** Toàn bộ hiệu ứng hình ảnh và âm thanh tổng hợp trực tiếp bằng code (Canvas 2D + Web Audio API), hoạt động 100% offline ở chế độ chơi thường.
- **Sẵn sàng đóng gói CH Play:** Tích hợp Capacitor Android + AdMob SDK (dùng Test ID trong quá trình dev) + hướng dẫn từng bước setup môi trường Android, ký `.aab`, và vượt qua vòng Closed Testing **12 tester × 14 ngày**.

### Ngoài phạm vi ở bản đầu tiên (Non-Goals)
- Không làm multiplayer real-time, đăng nhập tài khoản server hay backend phức tạp (lưu tiến độ cục bộ bằng `localStorage` / Capacitor Preferences; có thể thêm Google Play Games Services ở v1.1).
- Không làm đồ họa 3D nặng hoặc thuê họa sĩ vẽ hàng trăm sprite.
- Không tích hợp In-App Purchase (IAP) thanh toán thật ở bản MVP v1.0 (tập trung tối ưu 100% luồng quảng cáo AdMob trước; kiến trúc vẫn chừa sẵn điểm móc cho gói "Remove Ads" ở v1.1).

### Anti-Goals (Thất bại dù app chạy được)
- **Spam quảng cáo làm tụt retention:** Không bao giờ chèn Interstitial ngay trước màn ăn mừng Đột Phá hoặc sau mỗi 1 màn chơi 15 giây.
- **Màn chơi không giải được (Unsolvable Deadlock):** Mọi level sinh ra bắt buộc phải có ít nhất 1 chuỗi lời giải hợp lệ được kiểm chứng bằng thuật toán.
- **Cảm giác bấm "nhạt / khô":** Nếu bấm khối chỉ biến mất mà không có lực đẩy, hạt sáng, âm thanh tăng cao độ theo combo và rung nhẹ, game sẽ không đủ độ nghiện.
- **Vi phạm bản quyền hoặc chính sách CH Play:** Không dùng tài sản copy từ game khác, không dùng âm thanh/ảnh chưa rõ bản quyền, không đặt banner đè lên vùng chạm game (tránh lỗi *Accidental Clicks* của AdMob).

---

## 2. Các Ràng Buộc Thực Tế (Constraints)

1. **Môi trường hiện có trên máy Windows:** Đã có `Node.js`, `npm`, `Git`, `Python`. Chưa cài Java JDK 17/21, Android SDK, hay Android Studio — quy trình setup sẽ tách rõ:
   - **Giai đoạn 1 (Chạy ngay lập tức):** Phát triển, chơi thử và tinh chỉnh độ "sướng tay" trên trình duyệt với Vite + TypeScript.
   - **Giai đoạn 2 (Đóng gói CH Play):** Hướng dẫn cài đặt tối thiểu JDK + Android SDK (hoặc Android Studio), build `.apk`/`.aab` bằng Capacitor, gắn AdMob thật.
2. **Chính sách Google Play tài khoản cá nhân mới:** Bắt buộc chạy **Closed Testing tối thiểu 12 tester opt-in liên tục 14 ngày** trước khi mở Production (khuyến nghị tuyển 15–20 người để dự phòng).
3. **Chính sách AdMob:**
   - Phải dùng **Google Test Ad Unit IDs** trong suốt quá trình phát triển & test nội bộ (tuyệt đối không tự bấm quảng cáo thật để tránh khóa tài khoản).
   - Bắt buộc khai báo Privacy Policy URL + `app-ads.txt` (khi có website/landing page) + hỗ trợ hộp thoại đồng ý quyền riêng tư (UMP Consent cho EU/UK) trước khi phát hành rộng rãi.
4. **Đối tượng người chơi & Chính sách Google Play Families (Đề xuất của agent):** Định vị **Khán giả phổ thông (General Audience 13+, không nhắm riêng trẻ em)** — đây là chuẩn cho game puzzle AdMob để giữ eCPM tối ưu và tránh các ràng buộc khắt khe của chính sách Families (không dùng từ khóa/đồ họa nhắm trẻ em dưới 13 tuổi trên Store Listing).
5. **Đa ngôn ngữ linh hoạt (Đề xuất của agent):** Game dựa chủ yếu vào ký hiệu trực quan (mũi tên, màu sắc, biểu tượng), kèm nhãn ngắn hỗ trợ **Tiếng Việt & Tiếng Anh** (tự nhận diện ngôn ngữ máy + nút chuyển nhanh) để vừa thân thiện thị trường Việt Nam vừa tối ưu eCPM quảng cáo ở thị trường quốc tế (US/EU).

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

### 3.1. Phương án Game
| Phương án | Cơ chế chính | Đánh đổi | Kết luận |
| :--- | :--- | :--- | :--- |
| **A. Arrow Flow + Tu Tiên *(Đã chọn)*** | Puzzle trượt khối mũi tên ra khỏi lưới (30–60s/màn), kết hợp tiến trình Tu Tiên, Đột Phá Cảnh Giới, huy hiệu & combo hiệu ứng cao | Phụ thuộc lớn vào độ mượt animation, âm thanh, cảm giác chạm và đường cong độ khó | **Chọn** — Đúng trend top CH Play 2025–2026 (*Arrow Out / Flow*), 100% không phụ thuộc rào cản chữ viết, sinh được hàng trăm màn có kiểm chứng, bản sắc Tu Tiên độc đáo |
| B. One-Word Bridge | Giải đố 1 từ đa ngôn ngữ theo bản đồ quốc gia | Cần biên soạn dữ liệu từ vựng chuẩn xác cho từng ngôn ngữ; tốc độ kéo tải đại trà chậm hơn | Loại cho game đầu tiên (có thể làm game #2) |
| C. 60s Pulse Orbit | Mini arcade 1 chạm né vật cản 60s + nâng cấp | Cân bằng độ khó nhạy cảm, dễ gây ức chế và tụt retention sớm | Loại cho game đầu tiên |

### 3.2. Phương án Công nghệ (Đề xuất của agent)
| Stack | Ưu điểm | Đánh đổi | Kết luận |
| :--- | :--- | :--- | :--- |
| **TypeScript + HTML5 Canvas (Vite) + Capacitor + AdMob *(Đã chọn)*** | Chạy ngay trên máy có Node.js, test trực tiếp trên trình duyệt tức thì, đóng gói `.aab` Android chuẩn, tái sử dụng làm template cho nhiều game 2D | Không phù hợp cho game 3D nặng | **Chọn** — Tốc độ ra MVP nhanh nhất, chi phí học thấp nhất, đủ 60 FPS cho game 2D Puzzle nhiều hạt hiệu ứng |
| Godot 4 / Unity | Mạnh về 3D và hiệu năng native | Phải cài engine nặng, cấu hình export template phức tạp hơn cho MVP đầu tay | Không chọn ở giai đoạn này |

---

## 4. Thiết Kế Chi Tiết Game: *Linh Tiễn Đột Phá (Spirit Arrow Ascension)*

### 4.1. Luật Chơi Cốt Lõi (Core Loop)
- **Bàn chơi:** Lưới 2D từ `4×4` (màn đầu tiên) tăng dần lên `5×5`, `6×6`, `7×7`, `8×8`.
- **Khối Linh Tiễn (Arrow Tiles):** Mỗi ô có thể chứa 1 khối mang hướng mũi tên (`↑`, `↓`, `←`, `→`) và màu nguyên tố (Ngọc Bích, Hổ Phách, Thanh Lam, Tử Kim).
- **Hành động của người chơi:**
  - Chạm vào một khối → kiểm tra tia chiếu thẳng theo hướng mũi tên của khối đó tới mép bảng:
    - **Đường thông (không bị khối nào chắn):** Khối phóng vút ra khỏi bảng với vệt đuôi ánh sáng, phát tiếng chuông theo nốt nhạc tăng dần, cộng **Combo** và giải phóng không gian cho các khối phía sau.
    - **Đường bị chắn:** Khối lao tới chạm khối chắn rồi bật nhẹ lại (spring bounce), phát tiếng *thud* trầm, rung nhẹ màn hình, trừ **1 Tâm Lực (Tim — tối đa 3 tim/màn)** và reset chuỗi Combo.
- **Điều kiện thắng / thua:**
  - **Thắng:** Xóa sạch toàn bộ khối trên bảng.
  - **Toàn Mỹ (Perfect Clear):** Thắng mà không mất tim nào (3/3 tim) → thưởng thêm `+50% Linh Khí` + hiệu ứng hào quang vàng.
  - **Thua:** Hết 3 tim → hiện popup **Hồi Đan (Revive)** cho chọn xem 1 Rewarded Video để hồi 2 tim và giữ nguyên tiến độ màn đang chơi, hoặc bấm Chơi lại ngay.

### 4.2. Các Lớp Cơ Chế Mới Theo Mốc Màn Chơi (Canonical Level Schedule)
Cơ chế puzzle mới được mở khóa cố định theo **số màn chính tuyến (Level ID)** (tách biệt với tốc độ thăng Cảnh Giới bằng Linh Khí ở mục 4.4 để người chơi tu luyện nhanh vẫn gặp đủ thử thách mới theo lộ trình chuẩn):
1. **Màn 1–10:** Mũi tên cơ bản (4 hướng), lưới `4×4 → 5×5`. Màn 1–5 thiết kế thủ công (onboarding), màn 1 có vòng sáng chỉ trực tiếp 1 khối hợp lệ.
2. **Màn 11–25:** Mở khóa **Khối Băng Phong (Frozen Tile `❄`)** — có bộ đếm băng hiển thị trực tiếp (`1` hoặc `2`). Mỗi khi người chơi phóng thành công **bất kỳ khối nào**, bộ đếm băng của mọi khối Băng Phong giảm đi 1; về `0` sẽ vỡ băng và hoạt động như khối mũi tên bình thường. *(Quyết định của agent: chạm vào khối đang đóng băng chỉ rung nhẹ + tiếng băng va chạm, **không trừ tim** để tránh ức chế vô lý.)*
3. **Màn 26–45:** Mở khóa **Khối Xoay Trận (Spinner Tile `⟳`)** — sau mỗi lần 1 khối khác phóng thành công ra khỏi bảng, mọi khối Xoay Trận đang tồn tại tự quay `90°` theo chiều kim đồng hồ (tối đa 3–5 khối Xoay Trận/màn để giữ tính toán rõ ràng và hiệu năng solver nhanh).
4. **Màn 46–70:** Mở khóa **Ấn Khóa Liên Kết (Key `🔑` & Seal `🔒`)** — **Phong Ấn (`🔒`)** là chướng ngại đá **không có mũi tên**, không chạm được và chặn tia mũi tên đi qua. **Chìa Khóa (`🔑`)** là khối mũi tên bình thường gắn biểu tượng chìa khóa cùng màu; khi khối Chìa Khóa thoát khỏi bảng, toàn bộ Phong Ấn cùng màu đồng loạt vỡ tan (tối đa 1–2 cặp màu/màn).
5. **Màn 71–200 & Vô hạn (201+):** Kết hợp đa cơ chế trên lưới `6×6 → 8×8`, tự động lặp vòng biến thể seed vô hạn sau màn 200.

### 4.3. Thuật Toán Sinh Màn Luôn Giải Được & Xử Lý Bế Tắc (Solver & Deadlock Safety)
*(Quyết định kỹ thuật của agent để đảm bảo 0% màn lỗi)*
- Dùng **Seeded PRNG** theo số màn (`levelId`) để màn `N` của mọi người chơi giống hệt nhau.
- **Chiến lược sinh & kiểm chứng:**
  - Màn 1–5 thiết kế thủ công.
  - Màn 6+: sinh cấu trúc hình học đẹp mắt (vuông, kim cương, hoa sen, bát quái), gán hướng & cơ chế đặc biệt, sau đó chạy **State-Space Solver (`solver.ts`)** (mô phỏng đầy đủ hướng mũi tên, bộ đếm Băng Phong, góc quay Xoay Trận, Chìa Khóa/Phong Ấn bằng BFS/DFS giới hạn node) để xác nhận **tồn tại ít nhất 1 chuỗi nước đi xóa sạch 100% bảng** trong `< 10ms`.
  - Chấm điểm độ khó theo **tỉ lệ nước đi mở trung bình (Branching Factor)** để đường cong tăng đều theo từng chương.
- **Xử lý Bế Tắc Giữa Màn (Deadlock Recovery cho màn có Spinner):**
  - Với màn không có Spinner, mọi nước đi hợp lệ đều giữ bàn chơi giải được. Với màn có Spinner (màn 26+), đi đúng luật nhưng sai thứ tự vẫn có thể dẫn đến trạng thái **0 nước đi hợp lệ trong khi vẫn còn tim**.
  - Sau mỗi nước đi, `engine.ts` tự kiểm tra tập nước đi hợp lệ; nếu bằng 0 (khi bảng vẫn còn khối), game hiện thông báo **"Trận Pháp Bế Tắc!"** và cho người chơi chọn **1 lượt Hoàn Tác miễn phí (lùi 1 bước)** hoặc **Chơi lại màn** — tuyệt đối không để người chơi kẹt cứng.

### 4.4. Hệ Thống Thăng Cấp & Huy Hiệu Tu Tiên (Cultivation Progression & Badges)
*(Quyết định thiết kế của agent: Cảnh Giới tăng hoàn toàn bằng **Linh Khí (Qi/XP)**, tách rời số màn để Combo, Toàn Mỹ, Daily Challenge và quảng cáo `Tụ Linh x2` mang lại giá trị tăng cấp thật sự!)*

- **8 Đại Cảnh Giới** × 3 Tiểu Cảnh (*Sơ Kỳ / Trung Kỳ / Hậu Kỳ* — *Early / Mid / Peak* = **24 bậc tu luyện**), mỗi Đại Cảnh Giới mở khóa ngay **1 Huy hiệu Cảnh giới phát sáng** và **1 Theme bàn chơi tương ứng**:
  1. **Luyện Khí (Qi Gathering)** — Ngưỡng XP thấp (nhịp lên cấp nhanh trong 5–10 màn đầu) — Màu Ngọc Thanh (Jade)
  2. **Trúc Cơ (Foundation)** — Màu Thanh Lam (Azure)
  3. **Kim Đan (Golden Core)** — Màu Kim Hoàng (Gold)
  4. **Nguyên Anh (Nascent Soul)** — Màu Tử Linh (Violet)
  5. **Hóa Thần (Spirit Severing)** — Màu Hỏa Chu (Crimson)
  6. **Luyện Hư (Void Refining)** — Màu Tinh Không (Indigo)
  7. **Đại Thừa (Mahayana)** — Màu Bạch Ngọc (Celestial White)
  8. **Phi Thăng (Immortal Ascension)** — Màu Cửu Sắc (Prismatic Gold) + vòng thăng hoa vô hạn (*Thiên Tôn I, II, III...*).
- **Nguồn nhận Linh Khí (Qi):**
  - Mỗi khối phóng thành công (+Qi cơ bản × hệ số Combo).
  - Qua màn Toàn Mỹ 3/3 tim (`+50% Qi`).
  - Hoàn thành Thử Thách Hằng Ngày (Daily Challenge — thưởng lớn).
  - Xem quảng cáo **Tụ Linh x2** ở màn kết thúc (nhân đôi toàn bộ Qi & Linh Thạch của màn đó).
- **Thanh Tụ Linh & Sự Kiện Đột Phá (Breakthrough Event):**
  - Thanh Tụ Linh nằm cố định ngay đầu màn hình; mỗi khối phóng trúng bắn hạt sáng bay vào thanh này.
  - Khi đầy 100% ở **Tiểu Cảnh** (Sơ Kỳ → Trung Kỳ → Hậu Kỳ): kích hoạt hiệu ứng lóe sáng + nâng cấp danh hiệu tức thì + tặng **+1 lượt Thiên Nhãn miễn phí**.
  - Khi đầy 100% ở **Hậu Kỳ (Chuẩn bị sang Đại Cảnh Giới mới)**: màn chơi kế tiếp tự động được đánh dấu là **Màn Độ Kiếp / Đột Phá (Breakthrough Trial)** với khung viền sấm vàng. Vượt qua màn này sẽ phát hoạt cảnh Đột Phá (tối nhẹ 0.3s → sét vàng / đài sen bung nở → **Huy hiệu Đại Cảnh Giới mới** xoay sáng + tự động mở khóa **Theme Cảnh Giới** + tặng **+1 lượt Thiên Nhãn**).
- **Kinh tế Linh Thạch (Spirit Stones) & Tủ Bảo Vật (Armory Modal — 3 tab):**
  - **Linh Thạch** kiếm được từ qua màn Toàn Mỹ, hoàn thành Huy Hiệu Thành Tựu, Daily Challenge và quảng cáo `Tụ Linh x2`.
  - Để không chồng chéo với 8 Theme mở miễn phí theo Cảnh Giới, **Linh Thạch dùng để mở khóa 6 hiệu ứng Vệt Sáng & Kiểu Mũi Tên (Trail & Arrow Cosmetics)** (*Thanh Long*, *Kim Lôi*, *Hồng Liên*, *Tinh Tú*, *Băng Phách*, *Cửu Sắc*) ngay trong **Tủ Bảo Vật** (1 modal gọn gồm 3 tab: *Huy Hiệu* | *Theme Cảnh Giới* | *Vệt Sáng*).
- **Bộ sưu tập 12 Huy Hiệu Thành Tựu (Achievement Badges):**
  - *Bách Phát Bách Trúng* (5 màn Toàn Mỹ liên tiếp), *Liên Kích Vô Song* (đạt Combo x10 trong 1 màn), *Tốc Chiến Tốc Thắng* (qua màn dưới 12 giây), *Kiên Trì Tu Luyện* (chuỗi Daily Challenge 3 / 7 / 14 ngày), *Phá Băng Sư*, *Định Trận Sư*, *Phá Ấn Sư*... Mỗi huy hiệu thưởng Linh Thạch khi mở khóa.

### 4.5. Hệ Thống Hiệu Ứng "Sướng Tay" & Khuyến Khích Tích Cực (Juicy Feedback & Encouragement)
Đây là yếu tố cốt lõi tạo độ nghiện:
1. **Phản hồi chạm tức thì (< 16ms):**
   - Khối bấm trúng co nhẹ 5% (anticipation) trong 40ms rồi phóng tăng tốc ra ngoài theo đường cong ease-in, để lại **vệt đuôi hạt ánh sáng (particle ribbon)** theo Vệt Sáng đang trang bị.
   - Khi khối thoát khỏi mép bảng, phát ra chùm tia sáng nhỏ + **rung nhẹ Haptic** (`ImpactStyle.Light`, nâng lên `Medium` khi combo cao).
2. **Thang âm Ngũ Cung theo Combo (Procedural Web Audio):**
   - Tổng hợp tiếng đàn tranh/chuông ngọc bằng Web Audio API theo **thang ngũ cung (Pentatonic: C-D-E-G-A)** tăng dần cao độ với mỗi bước Combo liên tiếp (Combo x1 → x8+).
   - Chạm lỗi: âm trầm nhẹ + rung ngắn cảnh báo. Đột Phá: hợp âm arpeggio + tiếng chuông ngân.
3. **Cơ chế Combo theo Nhịp Chảy (Timed Flow Window — 3.5 giây) & Khuyến Khích:**
   - *(Quyết định của agent)* Combo có **cửa sổ duy trì 3.5 giây** hiển thị bằng thanh phát sáng mảnh ngay dưới chữ `Combo xN`. Bấm liên tiếp trong vòng 3.5 giây sẽ cộng dồn Combo; dừng suy nghĩ quá 3.5 giây chỉ reset hệ số Combo về `x1` (**không mất tim**) để vừa tạo nhịp chơi phấn khích, vừa không gây áp lực nếu người chơi muốn suy nghĩ chậm.
   - **Combo x3:** Popup chữ nổi ánh lam *"Chuẩn Xác!" / "Sharp!"* + viền bảng phát sáng nhẹ.
   - **Combo x5:** Popup ánh vàng *"Mượt Mà!" / "Flowing!"* + hạt sáng dày hơn.
   - **Combo x8+:** Popup ánh kim lửa *"Vô Song!" / "Ascendant!"* + hào quang quanh khung bảng + hệ số **Linh Khí `x1.5`**.
   - **Mở khóa chuỗi (Chain Unblock):** Khi 1 nước đi mở đường cho ≥ 3 khối khác cùng lúc, quét tia sáng qua các khối vừa được giải phóng kèm chữ *"Khai Thông!" / "Breakthrough Move!"*.
   - **Nhắc nhở tinh tế khi bí:** Đứng yên > 8 giây, nút **Thiên Nhãn (Hint)** khẽ nhấp nháy hào quang nhẹ (không che màn hình).

### 4.6. Luật Các Nút Hỗ Trợ (Undo / Hint / Restart) & Phác Thảo Giao Diện
- **Hoàn Tác (`↺ Undo`):** Lùi lại **1 nước đi hợp lệ gần nhất** (khôi phục toàn bộ trạng thái bàn cờ: vị trí khối, góc Spinner, số lớp Băng Phong, Ấn Khóa) — **không khôi phục tim đã mất hay chuỗi Combo** (để không cạnh tranh với quảng cáo Hồi Tim). Mỗi màn có **1 lượt Hoàn Tác miễn phí**; dùng tiếp trong cùng màn sẽ hiện badge `AD` (xem Rewarded Video để nhận thêm 1 lượt).
- **Thiên Nhãn (`👁 Hint`):** Dùng `solver.ts` tính trực tiếp từ trạng thái bảng hiện tại để chiếu hào quang vào đúng 1 khối thuộc đường thắng. Người chơi bắt đầu với **3 lượt miễn phí** (+1 lượt mỗi lần thăng cấp Tiểu Cảnh / Đại Cảnh Giới / Daily Challenge); khi về `0` sẽ hiện badge `AD` (xem Rewarded Video để dùng ngay).
- **Chơi Lại (`⟳ Restart`):** Luôn miễn phí; chỉ tính vào bộ đếm Interstitial nếu người chơi chơi lại / thua từ lần thứ 2 trở lên VÀ đã qua thời gian chờ 90 giây.
```text
┌───────────────────────────────────────┐
│ [Huy hiệu: Trúc Cơ Sơ Kỳ]  Lv.14  ⚙  │  <- Header: Bấm huy hiệu để xem Tủ Huy Hiệu
│ [████████████░░░░░░] 78% Linh Khí     │  <- Thanh tiến độ Đột Phá (hạt sáng bay vào đây)
│        ♥ ♥ ♥        Combo x5 ★        │  <- Tim + trạng thái Combo nổi bật
├───────────────────────────────────────┤
│                                       │
│       ┌───┬───┬───┬───┬───┐           │
│       │ → │ ↓ │ ❄ │ ← │ ↓ │           │  <- Bàn chơi Canvas 2D (vùng chạm lớn, thoáng)
│       ├───┼───┼───┼───┼───┤           │     Hiệu ứng hạt, hào quang, chữ khen bay ở đây
│       │ ↑ │ 🔑│ → │ ↑ │ ← │           │
│       └───┴───┴───┴───┴───┘           │
│                                       │
├───────────────────────────────────────┤
│  [↺ Hoàn Tác]  [👁 Thiên Nhãn]  [⟳]  │  <- 3 nút hỗ trợ (có badge "AD" nhỏ khi hết lượt free)
├───────────────────────────────────────┤
│     [ AdMob Adaptive Banner 50dp ]    │  <- Tách biệt rõ ràng với vùng nút bấm (>= 16dp)
└───────────────────────────────────────┘
```

---

## 5. Chiến Lược Kiếm Tiền Quảng Cáo (AdMob Monetization Blueprint)

Thiết kế quảng cáo theo nguyên tắc **"Giúp người chơi vượt ải, không phá dòng cảm xúc"**:

| Vị trí Quảng cáo | Loại Ad | Điều kiện kích hoạt | Mục tiêu |
| :--- | :--- | :--- | :--- |
| **Thiên Nhãn (Hint)** | Rewarded Video | Bắt đầu có 3 lượt miễn phí (+1 khi thăng cấp / Daily Challenge); bấm khi về `0` → xem video để soi ngay 1 khối thuộc đường thắng | Tỉ lệ xem tự nguyện cao nhất + eCPM cao nhất |
| **Hoàn Tác (Undo)** | Rewarded Video | Mỗi màn có 1 lượt miễn phí (lùi 1 nước đi hợp lệ); bấm từ lượt thứ 2 trong màn → xem video để lùi thêm | Hỗ trợ mạnh ở màn có Xoay Trận (Spinner) |
| **Hoàn Đan (Revive +2 Tim)** | Rewarded Video | Hiện khi hết 3 tim (đặc biệt hấp dẫn khi bảng chỉ còn ít khối) | Cứu màn sắp thắng, tạo động lực xem cực mạnh |
| **Tụ Linh x2 (Double Qi)** | Rewarded Video | Nút tùy chọn trên màn thắng / màn Đột Phá để nhân đôi Linh Khí & Linh Thạch | Tăng số lần xem tự nguyện mà không ép buộc |
| **Chuyển màn tự nhiên** | Interstitial | **Bật từ màn 5 trở đi** (màn 1–4 0% quảng cáo chen ngang để giữ người chơi mới); sau đó giới hạn tối đa **1 lần mỗi 3 màn** VÀ cách nhau **ít nhất 90 giây**. **Cấm tuyệt đối** hiện trước lễ Đột Phá Cảnh Giới | Doanh thu nền ổn định, bảo vệ Day-1 Retention |
| **Chân màn hình** | Adaptive Banner | Cố định dưới đáy màn chơi, có khoảng đệm an toàn `>= 16dp` tách khỏi thanh công cụ | Doanh thu phụ đều đặn, tuân thủ chặt chính sách chống click nhầm của AdMob |

- **Lộ trình tối ưu doanh thu sau khi có traffic:** Khởi đầu bằng **AdMob** đơn thuần cho đơn giản → khi đạt > 1.000 DAU, bật **AdMob Mediation** (thêm Unity Ads / AppLovin bidding) để đẩy eCPM tăng 20–40%.

---

## 6. Kiến Trúc "Nhà Máy Game" & Quy Trình Xuất Bản CH Play

### 6.1. Kiến Trúc Mã Nguồn Tái Sử Dụng (Reusable Game Template)
Tách rõ **Core Engine (dùng chung cho mọi game sau)** và **Game Module (riêng cho Linh Tiễn Đột Phá)** trong cùng repo:
```text
src/
├── core/                  # Khung tái sử dụng cho game #2, #3...
│   ├── ads/               # AdService abstraction (Mock web / Capacitor AdMob thật + frequency cap)
│   ├── audio/             # Procedural Web Audio Synth (ngũ cung, SFX, mute toggle)
│   ├── haptics/           # Wrapper rung phản hồi (Web fallback / Capacitor Haptics)
│   ├── storage/           # Lưu tiến độ, streak, huy hiệu, cài đặt ngôn ngữ
│   ├── i18n/              # Từ điển VI / EN nhẹ gọn
│   └── analytics/         # Event logger cục bộ (tỉ lệ thắng/thua/xem ad từng màn để cân bằng)
├── game/                  # Logic riêng của Linh Tiễn Đột Phá
│   ├── types.ts           # Mô hình lưới, khối, cảnh giới, huy hiệu
│   ├── generator.ts       # Bộ sinh level seeded + kiểm chứng giải được 100%
│   ├── solver.ts          # Bộ tìm nước đi đúng (phục vụ cả kiểm chứng & nút Thiên Nhãn)
│   ├── cultivation.ts     # Hệ thống 8 Cảnh Giới, Đột Phá, 12 Huy Hiệu & Theme mở khóa
│   ├── renderer.ts        # Canvas 2D renderer (khối ngọc, hiệu ứng hạt, sét đột phá, chữ khen)
│   └── engine.ts          # Game loop 60fps, xử lý chạm, combo, animation state machine
└── ui/                    # HUD, Modal Đột Phá, Tủ Bảo Vật (3 tab: Huy Hiệu/Theme/Vệt Sáng), Daily Challenge, Cài đặt
```
- **Lưu ý quan trọng:** Toàn bộ logic thuần (`generator.ts`, `solver.ts`, `cultivation.ts`, `AdService` frequency cap) tách khỏi Canvas/DOM để viết **unit test tự động (Vitest)** đảm bảo 100% level sinh ra đều giải được và luật quảng cáo không bao giờ vi phạm ngưỡng giới hạn.

### 6.2. Quy Trình Đưa Lên CH Play (Tích hợp sẵn thành tài liệu hướng dẫn trong repo)
Dự án sẽ đi kèm bộ tài liệu vận hành tại `docs/play-store-playbook.md` gồm 5 bước thực chiến:
1. **Setup môi trường build Android trên Windows:** Cài JDK 17 + Android Studio (hoặc Android Command-Line Tools), đồng bộ `npx cap add android && npx cap sync`, tạo keystore ký phát hành (`.jks`) và giữ an toàn bản sao lưu.
2. **Tạo tài khoản & cấu hình AdMob:** Tạo App trên Google AdMob, tạo 3 Ad Unit (Banner, Interstitial, Rewarded), cấu hình `AndroidManifest.xml` với App ID, chuyển cờ từ Test ID sang Production ID chỉ ở bản release.
3. **Chuẩn bị Store Listing (ASO):** Tên app, mô tả ngắn/dài chuẩn từ khóa tiếng Việt + tiếng Anh, App Icon `512×512`, Feature Graphic `1024×500`, 4–6 ảnh chụp màn hình nổi bật cảnh Đột Phá & Huy Hiệu, Privacy Policy URL miễn phí (host bằng GitHub Pages).
4. **Build `.aab` & Vượt vòng Closed Testing (12 tester × 14 ngày):**
   - Xuất file signed `app-release.aab` từ Gradle.
   - Đẩy lên track **Closed Testing**, tuyển 15–20 tester (bạn bè + cộng đồng trao đổi test như `r/AndroidClosedTesting`).
   - Đẩy ít nhất 1–2 bản cập nhật nhỏ (sửa lỗi/cân bằng màn) trong 14 ngày để thể hiện hoạt động cải thiện thật trước khi nộp đơn xin mở **Production**.
5. **Theo dõi chỉ số sau phát hành:** Theo dõi Crash-free rate (>99%), độ khó bị kẹt ở màn nào (tinh chỉnh generator), tỉ lệ xem Rewarded Ad và eCPM để tối ưu bản cập nhật v1.1 (thêm Daily Leaderboard / gói Remove Ads).

---

## 7. Những Quyết Định Do Agent Đề Xuất Mặc Định & Phần Dành Cho Builder

### Quyết định mặc định do agent đề xuất (bạn có thể yêu cầu đổi trước khi chốt)
1. **Tên game tạm thời:** *Linh Tiễn Đột Phá* (tên quốc tế: *Spirit Arrow: Ascension*) — dễ hiểu, đậm chất Tu Tiên, sạch bản quyền.
2. **Ngôn ngữ hiển thị:** Song ngữ **Việt / Anh** (tự nhận diện ngôn ngữ điện thoại, có nút đổi trong Cài đặt).
3. **Chế độ chơi bản v1.0:** Gồm **Chế độ Chính tuyến (200 màn + vô hạn sau màn 200)** + **Thử Thách Hằng Ngày (Daily Challenge — 1 màn đặc biệt/ngày lấy chuỗi Streak & thưởng lớn)** + **Tủ Bảo Vật 3 tab (Huy Hiệu / 8 Theme Cảnh Giới / 6 Vệt Sáng mua bằng Linh Thạch)**.
4. **Cơ chế Tu Tiên & Combo:** Cảnh Giới tăng theo **Linh Khí (Qi/XP)** (tách khỏi số màn mở khóa cơ chế mới), Combo có **cửa sổ 3.5 giây** (hết giờ chỉ reset hệ số, không mất tim), và tự phát hiện Bế Tắc trên màn Spinner.
5. **Đối tượng & Quảng cáo bản đầu:** Khán giả phổ thông **13+ (non-child-directed)**, chỉ tập trung **Google AdMob** (Rewarded + Interstitial + Banner), chưa gắn IAP thanh toán.
6. **Khung giao diện UI:** Dùng **Vanilla TypeScript + CSS thuần** bọc quanh Canvas 2D để dung lượng bundle siêu nhỏ và khởi động tức thì trên máy Android tầm trung.

### Phần để lại cho giai đoạn Lập Kế Hoạch & Xây Dựng (Left to the Builder)
- Tỉ lệ chính xác các tham số animation easing, kích thước hạt particle và bảng mã màu cụ thể cho từng trong 8 Theme Cảnh Giới.
- Chi tiết cấu trúc file cấu hình Vite, Capacitor (`capacitor.config.ts`), và kịch bản test tự động Vitest.
- Bản thiết kế chi tiết từng màn onboarding 1–5 và ngưỡng độ khó cụ thể cho từng chương.
