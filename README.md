# VocabNote – Sổ từ vựng tiếng Anh (v1.12)

Ứng dụng web học từ vựng (PWA). Chạy trên máy tính và điện thoại, có thể **cài như ứng dụng** từ trình duyệt.

## Dữ liệu được lưu ở đâu?

```
  Máy tính ──┐
             ├──►  Google Drive của bạn
  Điện thoại ┘       └── Vocab-app-folder/
                            └── vocab-data.json   ← file DUY NHẤT
```

- Mỗi tài khoản Google chỉ có **1 file dữ liệu**. Điều kiện là cùng một Google OAuth Client ID. Máy tính hay điện thoại đều đọc và ghi chung file này.
- Ứng dụng **không lưu file trên máy**. Trình duyệt chỉ giữ một bản tạm để ứng dụng chạy nhanh và vẫn học được khi mất mạng. Khi có mạng lại, bản tạm được đồng bộ lên Drive.
- Nếu Drive lỡ có nhiều file `vocab-data.json` (ví dụ do 2 máy kết nối cùng lúc), ứng dụng tự gộp vào file cũ nhất rồi chuyển các file thừa vào thùng rác.

## Khi mở ứng dụng
Người dùng đăng nhập bằng tài khoản Google đã được cấp quyền, rồi màn hình kết nối hiện lên chỉ với **1 nút: Kết nối Google Drive**.
- Màn hình hiện tài khoản đang đăng nhập (kèm liên kết *Đổi tài khoản* và *Quản trị* cho quản trị viên).
- Bấm **Kết nối Google Drive**. Ứng dụng tìm thư mục `Vocab-app-folder` và file `vocab-data.json` trong Drive của tài khoản đó: **đã có** thì tải về để dùng, **chưa có** thì tự tạo mới.
- Người dùng **không cần nhập mã kết nối** (Google OAuth Client ID). Máy chủ chỉ cấp mã này cho ứng dụng sau khi đã xác minh tài khoản và thấy tài khoản nằm trong danh sách được phép. Mã chỉ giữ trong bộ nhớ của trang, không lưu trong trình duyệt hay file nào trên máy người dùng.
- Mã kết nối chỉ được xem và đổi tại trang quản trị `/admin` (xem phần *Cổng kiểm tra người dùng* bên dưới).

Ghi chú kỹ thuật: mỗi **Client ID** dùng với mỗi **tài khoản Google** ứng với đúng **1 thư mục `Vocab-app-folder`** và **1 file `vocab-data.json`**. Đổi sang Client ID khác thì ứng dụng **không thấy** file cũ (quyền `drive.file`), nên sẽ tạo thư mục và file mới.

Trong lúc học:
- **Tự động đồng bộ**: mỗi thay đổi được gửi lên Drive sau vài giây.
- Có thể bấm **Đồng bộ** (nút ở góc trên, hoặc trong Cài đặt) bất cứ lúc nào.
- Tắt tự động đồng bộ tại **Cài đặt → Tự động đồng bộ**.

Dùng máy công cộng: học xong bấm **Đăng xuất & xoá dữ liệu trên máy này**. Dữ liệu trên Drive vẫn nguyên.

## Thông tin lưu cho mỗi từ vựng (v1.23)
Khung **Thêm / Sửa từ vựng** chia thành các phần, theo thứ tự hay dùng khi học:

| Phần | Nội dung | Dùng ở đâu |
|---|---|---|
| Từ vựng, phiên âm, từ loại, **cấp độ** (A1–C2, khung CEFR) | Cấp độ giúp biết từ nào cần học trước | Danh sách, chi tiết, thẻ ôn tập |
| **Nghĩa & hình ảnh** | Mỗi nghĩa một ô (Enter để thêm ô, ↑ để đổi thứ tự, dán nhiều dòng thành nhiều nghĩa). Ô vuông bên trái mỗi nghĩa mở **bộ chọn hình** giống thẻ *Học qua hình ảnh, video*: Google Hình ảnh theo nghĩa tiếng Việt (dán / kéo thả), ảnh giấy phép mở Openverse / Wikimedia, link ảnh, ảnh từ máy | Chi tiết, thẻ ôn tập (nghĩa kèm hình), Học qua hình ảnh |
| Ví dụ | Câu tiếng Anh, dịch, phân tích ngữ pháp | Như trước |
| **Cách dùng** | *Kết hợp từ & cụm từ*, *Họ từ* (mỗi dòng một mục, vd `resilience (n): khả năng phục hồi`), *Ghi chú & mẹo nhớ* | Chi tiết (đọc được phần tiếng Anh), mặt sau thẻ ôn tập, tìm kiếm |
| **Từ liên quan** | Đồng nghĩa, trái nghĩa và **Liên kết với từ đã lưu** (gõ để chọn từ trong sổ). Ứng dụng gợi ý các từ trong sổ trùng với đồng nghĩa / trái nghĩa / họ từ | Chi tiết: mục *Từ liên quan trong sổ* (bấm để mở từ đó, kèm lý do liên quan và **liên kết ngược** từ các từ nhắc tới từ này); từ chưa có trong sổ có nút *Thêm vào sổ* |
| Chủ đề | Như trước | Lọc, học theo chủ đề |
| **Nguồn gốc của từ** (v1.25, tuỳ chọn) | Đoạn văn bản nơi gặp từ (gõ hoặc dán, tối đa 10.000 ký tự; nút *Dán từ bộ nhớ tạm* tự đưa link vào ô link) và **đường link nguồn** (mỗi dòng một link, thiếu `https://` tự thêm) | Chi tiết: nút gập/mở **Nguồn gốc của từ** ngay dưới từ – đoạn văn có tô sáng từ cần học, nút *Nghe đoạn văn*, *Sao chép*, danh sách link mở tab mới. Lưu trong trường `origin`, `originUrl`; Excel có cột *Nguồn gốc (đoạn văn)*, *Link nguồn*; tìm kiếm cũng tìm trong đoạn văn |

**Tra từ điển → Điền tự động** điền tất cả các phần còn trống: nghĩa (mỗi nghĩa một ô), phiên âm, từ loại, cấp độ, kết hợp từ & cụm từ, họ từ, ghi chú, đồng/trái nghĩa, ví dụ. Cấp độ và họ từ do AI cung cấp (từ đã tra bằng AI trước v1.23 chưa có hai mục này).

Hình ảnh được lưu theo nội dung nghĩa (trường `pics` của từ), dùng chung với *Học qua hình ảnh, video*: gắn ở đâu cũng thấy ở chỗ kia. Từ cũ không cần chuyển đổi: các trường mới (`level`, `colloc`, `family`, `related`) để trống.

## Tra từ điển (nguồn mở + AI, v1.22)
Trong **Thêm từ vựng mới**, gõ từ rồi bấm **Tra từ điển**. Ứng dụng tổng hợp từ 3 nguồn, đều hợp pháp:
- **Wiktionary tiếng Việt** (vi.wiktionary.org, giấy phép CC BY-SA 4.0): phiên âm, nghĩa tiếng Việt theo từ loại, ví dụ có bản dịch, thành ngữ. Phần lớn dữ liệu Anh–Việt ở đây đến từ dự án Từ điển tiếng Việt miễn phí (FVDP).
- **Free Dictionary API** (dictionaryapi.dev, dữ liệu Wiktionary tiếng Anh, CC BY-SA): bản ghi âm người bản xứ, định nghĩa Anh–Anh, đồng nghĩa / trái nghĩa.
- **AI** (Claude, mặc định Haiku 5.5 – rẻ nhất): soạn thêm nghĩa tiếng Việt, 1–2 câu ví dụ có dịch cho mỗi nghĩa, cấp độ CEFR, họ từ, ghi chú cách dùng (lỗi hay gặp), cụm từ, kết hợp từ, đồng/trái nghĩa. Chỉ chạy cho người được quản trị viên cho dùng AI (xem *Cài đặt AI tại `/admin`*).

Cách hoạt động:
- Dữ liệu mở hiện ngay; phần AI hiện tiếp sau vài giây (dòng *AI đang soạn…*). Người không được dùng AI vẫn có kết quả từ nguồn mở, kèm dòng ghi lý do.
- **Mỗi từ chỉ tốn tiền AI một lần**: kết quả được lưu trên server (bảng D1 `dict_cache`) và dùng chung cho mọi người, kể cả người không có quyền dùng AI. Dữ liệu mở được làm mới sau 30 ngày.
- Chi phí AI khoảng **10–15 đồng mỗi từ mới** với Haiku (khoảng 300 đồng với Sonnet). Mỗi người tra tối đa 60 từ mới bằng AI mỗi ngày (quản trị viên đổi được), không tính vào số lượt AI viết truyện / kiểm tra câu.
- **Tổng hợp**: nghĩa mà nhiều nguồn cùng nêu (so từng ý, bỏ dấu) được ghép làm một và xếp lên trước, kèm nhãn số nguồn và tên nguồn, vd **2/3 · AI · Wiktionary**; các mục còn lại xếp xen kẽ giữa các nguồn, mỗi mục ghi rõ nguồn. Phiên âm theo đa số; nếu các nguồn ghi khác nhau thì ưu tiên AI (Anh–Mỹ), rồi Wiktionary.
- **Điền tự động** điền các ô còn trống: phiên âm, từ loại, cấp độ, tối đa 5 nghĩa được nhiều nguồn xác nhận nhất, kết hợp từ & cụm từ, họ từ, ghi chú, đồng/trái nghĩa và 2 câu ví dụ có dịch. Bấm **+ Nghĩa / + Ví dụ / + Kết hợp / + Họ từ / + Ghi chú** để chèn từng mục.
- Cuối bảng có dòng ghi nguồn và giấy phép (CC BY-SA) theo yêu cầu của Wiktionary, cùng các liên kết **Cambridge Anh–Việt, Oxford, Google Dịch, YouGlish** để tự mở trang và đối chiếu. Ứng dụng **không đọc hay sao chép nội dung** của các trang này.

> Trình duyệt gọi `/api/dict?q=…` (dữ liệu mở + phần AI đã lưu) và `/api/dict/ai` (nhờ AI soạn) trên server của ứng dụng (`server/dict.js`), chỉ cho người đã đăng nhập. Khi chạy thử bằng `dev-server.py` (không có server), nút Tra từ điển dùng từ điển Anh–Anh dự phòng.

## Phân tích ngữ pháp trong câu ví dụ
Mỗi câu ví dụ có 3 phần: **câu tiếng Anh**, **dịch nghĩa**, **phân tích ngữ pháp**. Phần phân tích ghi các điểm ngữ pháp của từ/cụm từ trong câu: dạng từ, vị trí, cấu trúc đi kèm, thì...
- Nút **✨ Gợi ý** tạo bản nháp tự động dựa trên quy tắc. Bản nháp có thể chưa chính xác, hãy đọc lại và sửa.
- Phần phân tích hiện trong chi tiết từ, trên thẻ học và trong file Excel (cột *Ngữ pháp ví dụ 1–3*).

## Học & ôn tập: 4 mức đánh giá
Sau khi lật thẻ, bạn tự chấm xem mình nhớ từ đến đâu. Ứng dụng dựa vào đó để hẹn ngày ôn lại:

| Nút | Khi nào chọn | Lần ôn tiếp theo |
|---|---|---|
| 😵 **Quên (1)** | Không nhớ ra, hoặc nhớ sai nghĩa | Hỏi lại ngay trong buổi học này |
| 😓 **Khó (2)** | Nhớ ra, nhưng phải nghĩ rất lâu | Ôn lại sớm |
| 🙂 **Nhớ (3)** | Nhớ đúng sau một chút suy nghĩ | Khoảng cách ôn tăng dần |
| 🤩 **Dễ (4)** | Nhớ ngay lập tức, rất chắc chắn | Khoảng cách ôn tăng nhanh nhất |

Mỗi nút ghi rõ thời điểm ôn lại. Bấm **Bốn mức này khác nhau thế nào?** để xem giải thích. Trên máy tính có thể bấm phím 1–4.

## Trang Học: nhóm thẻ và cài đặt
- Các thẻ chia 4 nhóm: **Ghi nhớ từ vựng** (Thẻ ghi nhớ, Trắc nghiệm, Gõ từ, Nghe & chép, Luyện viết tay), **Luyện dùng từ trong câu** (Đặt câu với từ vựng, Ứng dụng đọc hiểu, Học qua hình ảnh, video), **Luyện âm với từ vựng** (Luyện nói nhại – Shadowing; từ v1.25.1) và **Trò chơi từ vựng**.
- Khung màu tím ở đầu trang là **cài đặt chung** cho mọi thẻ: *Học từ nào?*, *Số lượng từ muốn học*, *Chiều hỏi*.
- Dưới ô *Học từ nào?* (số trong ngoặc là số từ của mỗi mục) có nút **Xem danh sách … từ**: xổ ra các từ của mục đang chọn; chạm vào một từ để mở thông tin chi tiết của từ đó (như ở mục Từ vựng).
- Dưới ô *Học từ nào?* có dòng giải thích ngắn nhóm đang chọn gồm những từ nào, và nút **Các nhóm này là gì, vì sao có?** (v1.25) mở bảng giải thích từng nhóm: *Gồm* những từ nào, *Vì sao* có nhóm này, *Nên dùng* khi nào, kèm gợi ý lộ trình học.
- Nút **⚙** trên mỗi thẻ mở **cài đặt riêng** cho thẻ đó (chỉ hiện các mục thẻ đó dùng). Thẻ có cài đặt riêng hiện dòng "Riêng: …". Cài đặt lưu trong `vn.settings` (`modeOpts`) trên từng thiết bị.

## Sổ từ vựng: các nhóm từ
Dưới hàng nhóm (Đến hạn ôn, Mới, Đang học, Đã thuộc, ★ Đánh dấu) có mục **Các nhóm từ này là gì?** giải thích mỗi nhóm hình thành thế nào (theo ôn tập ngắt quãng) và giúp gì cho người học.

## Thống kê
Gợi ý học hôm nay (có nút bắt đầu ngay), các chỉ số kèm thanh tiến độ, lượt ôn 14 ngày (đúng / chưa đúng), mức độ ghi nhớ (chạm để mở danh sách), từ hay quên nhất, lịch ôn 7 ngày tới và lịch hoạt động 12 tuần.

## Menu và ghim tính năng
- Menu cố định: **Từ vựng, Học, Thống kê, Cài đặt, Hướng dẫn**. Trên điện thoại, thanh dưới có Từ vựng, Học, Thống kê, Cài đặt; Hướng dẫn mở bằng nút **?** ở trên cùng.
- **Luyện viết tay** mở từ mục **Học**.
- Mỗi thẻ trong **Học & ôn tập** có nút **ghim**. Tính năng đã ghim hiện thêm:
  - ở menu trái (máy tính), có dấu × để bỏ ghim;
  - ở thanh dưới (điện thoại); nếu nhiều mục thì vuốt ngang.
- **Máy tính và điện thoại có danh sách ghim riêng.** "Điện thoại" là màn hình hẹp (≤ 860px) có thanh menu dưới; "máy tính" là màn hình rộng có menu trái.
- Danh sách ghim lưu trong `vocab-data.json` trên Google Drive, mục `prefs.pins.desktop` và `prefs.pins.mobile`, mỗi mục có `list` và mốc thời gian `at`. Vì vậy ghim không mất khi xoá dữ liệu trình duyệt hay đổi máy; chỉ mất khi bạn bỏ ghim. Nếu hai máy cùng loại sửa lệch nhau, danh sách sửa sau cùng được giữ.

## Học qua hình ảnh, video (Học → Luyện dùng từ trong câu → Học qua hình ảnh, video)
- **Thông tin từ**: phiên âm, các nghĩa, đồng nghĩa / trái nghĩa, câu ví dụ. Có nút đọc, đọc chậm, thu âm và so sánh.
- **Mỗi nghĩa một hình**: mỗi dòng trong ô *Nghĩa* là một nghĩa. Ảnh có thể lấy từ:
  - **Google Hình ảnh**, tìm theo **nghĩa tiếng Việt** của nghĩa đó (ô từ khoá điền sẵn ý đầu tiên của nghĩa, sửa được). Bấm **Mở Google Hình ảnh** để mở tab Google; chọn hình rồi:
    - máy tính: chuột phải vào hình → **Sao chép hình ảnh**, hoặc kéo hình thả vào khung *Dán hình*;
    - điện thoại: nhấn giữ hình → **Sao chép hình ảnh** hoặc **Sao chép địa chỉ hình ảnh**;
    - quay lại ứng dụng, bấm **Dán hình vào nghĩa N** (hoặc nhấn `Ctrl+V`). Hình được gắn ngay vào đúng nghĩa đó.
    Hình đã sao chép được thu nhỏ rồi lưu trong file dữ liệu; link ảnh thì chỉ lưu đường link (link dạng `google.com/imgres?imgurl=…` được tự chuyển về link ảnh thật). Ảnh có ghi nguồn *Google Hình ảnh*.
  - kho ảnh giấy phép mở **Openverse** hoặc **Wikimedia Commons** (miễn phí, không cần khoá API);
  - link ảnh `https://` do bạn dán vào;
  - ảnh tải từ máy hoặc chụp bằng điện thoại. Ảnh này được thu nhỏ còn 480px rồi lưu ngay trong file dữ liệu.
- Hình được lưu trong trường `pics` của từ, trong `vocab-data.json` trên Google Drive.
- **Đặt câu theo hình**: gõ phím, viết tay hoặc nói. Sau đó có thể:
  - kiểm tra ngữ pháp thông thường (LanguageTool) và xem phân tích cách dùng từ, hoặc **Kiểm tra bằng AI** để phân tích sâu (xem mục Đặt câu với từ vựng);
  - dịch nghĩa câu bằng Google Dịch (dự phòng: MyMemory). Bản dịch sửa lại được;
  - thu âm và so sánh với giọng đọc chuẩn;
  - lưu câu cùng bản dịch làm câu ví dụ.
- **Video**: nút mở **YouGlish** (theo giọng Anh-Mỹ / Anh-Anh trong Cài đặt) và **YouTube** (nghĩa, cách phát âm, câu ví dụ).

## Đặt câu với từ vựng (Học → Luyện dùng từ trong câu)
Chọn một từ trong sổ, rồi đặt câu bằng một trong 3 cách:
- **Gõ phím**.
- **Viết tay** trên bảng lớn (trên điện thoại tràn hết chiều ngang khung). Bấm **Phóng to bảng** để bảng gần bằng cả màn hình. Viết xong một từ, ứng dụng tự nhận dạng chữ; chạm vào gợi ý để thêm vào câu.
- **Nói**: bấm micro rồi đọc câu. Chữ hiện ra trên màn hình khi bạn nói.

Sau đó có thể:
- **Đọc to** câu vừa viết.
- Kiểm tra câu, chia làm 2 phần (cũng có ở **Học qua hình ảnh, video**):
  - **Phần 1 – Kiểm tra ngữ pháp** (thông thường, miễn phí, LanguageTool): lỗi được gạch chân, kèm **giải thích bằng tiếng Việt**, gợi ý sửa (bấm để sửa ngay) và phân tích ngữ pháp của từ trong câu. Thông báo gốc tiếng Anh vẫn xem được khi bấm *Thông báo gốc*.
  - **Phần 2 – Kiểm tra bằng AI** (phân tích sâu, dùng 1 lượt AI): điểm 0–10 kèm nhận xét, câu đã sửa (bấm **Dùng câu đã sửa**), từng lỗi với loại lỗi (thì, mạo từ, giới từ, hoà hợp chủ–động, kết hợp từ, trật tự từ…) và lời giải thích, đánh giá **cách dùng từ đang học** đúng nghĩa chưa, **phân tích cấu trúc câu**, **độ tự nhiên & văn phong**, 2 **câu hay hơn** kèm dịch nghĩa (bấm để dùng), bản dịch câu của bạn. Ở Học qua hình ảnh, AI kiểm tra theo đúng nghĩa đang luyện.
- **Lưu làm câu ví dụ** cho từ đó.

## Luyện nói nhại – Shadowing (Học → Luyện âm với từ vựng, v1.24)
Kỹ thuật shadowing: nghe câu mẫu và nói đuổi theo gần như cùng lúc, bắt chước phát âm, trọng âm, nối âm, ngữ điệu, tốc độ.
- **Hai mức**
  - **Thông thường** (miễn phí): câu ví dụ của các từ trong nhóm “Học từ nào?” (nút ⚙ trên thẻ), hoặc văn bản bạn dán vào (tự tách câu; câu quá dài tách theo dấu phẩy).
  - **AI theo cấp độ** (1 lượt AI/bài): chọn cấp độ A2 / B1 / B2 / C1, dạng bài (đời sống, hội thoại 2 người, kể chuyện, thuyết trình, bản tin, phỏng vấn/IELTS Speaking), độ dài, chủ đề, số từ trong sổ cần dùng. AI viết văn nói tự nhiên theo cấp độ (độ dài câu, từ vựng, cấu trúc), kèm dịch nghĩa, **dấu / ngắt cụm**, **từ nhấn trọng âm**, **mẹo phát âm từng câu** và trọng tâm phát âm của bài. Tốc độ đọc tự đặt theo cấp độ (A2 0,75× … C1 1,05×).
- **4 bước luyện**: Nghe hiểu (có dịch) → Nghe + nhìn chữ (chữ chạy theo giọng đọc) → Nhại theo chữ → Nhại không nhìn chữ (chữ bị ẩn).
- **Giọng đọc**: dùng giọng đọc có sẵn trong trình duyệt, ưu tiên giọng tự nhiên (đánh dấu ★: Microsoft … Online (Natural) trên Edge, giọng Google trên Chrome, giọng Enhanced/Premium trên iPhone/Mac). Đổi giọng, tốc độ 0,5–1,3×, số lần nghe mẫu; hội thoại dùng 2 giọng khác nhau.
- **Chấm tự động** (Chrome/Edge, cần mạng): *Nhại cùng lúc* (giọng mẫu và micro chạy cùng lúc, nên đeo tai nghe) hoặc *Nghe rồi nhắc lại*. Trình duyệt chuyển giọng nói thành chữ, so từng từ với câu mẫu (hiểu viết tắt, số; thiếu đuôi -s/-ed tính là gần đúng); đo mức âm thanh để tính tốc độ (từ/phút so với giọng mẫu) và số lần ngừng lâu. Điểm = 60% từ đúng + 25% tốc độ + 15% trôi chảy. Từ được tô xanh / cam / đỏ; nghe lại giọng mình, so sánh “mẫu → bạn”; kết quả cả bài và các câu nên luyện lại.
- **Nhận xét bằng AI** (1 lượt): gửi câu mẫu, chữ máy nghe được và các số đo lên `/api/ai/shadow-check`; AI chỉ ra âm cần sửa (lỗi hay gặp của người Việt: âm cuối, -s/-ed, /θ/ /ð/…), trọng âm – nối âm – ngữ điệu, tốc độ và một bài tập nhỏ. AI **không nghe bản ghi âm** (bản ghi chỉ ở trên máy bạn), nên nhận xét là gợi ý dựa trên kết quả nhận dạng.

## Ứng dụng đọc hiểu (Học → Luyện dùng từ trong câu)
Có 2 thẻ: **Đoạn văn từ sổ từ vựng** và **Dán văn bản của bạn**.

**Đoạn văn từ sổ từ vựng** – bước 1 chọn cách tạo đoạn văn, bước 2 chọn tuỳ chọn:
- **Ghép câu ví dụ**: nối các câu ví dụ có sẵn của từng từ (từ chưa có ví dụ thì lấy câu có dịch từ từ điển của ứng dụng: Wiktionary tiếng Việt hoặc mục AI đã có người tra) bằng từ nối. Nhanh, không cần AI, nhưng các câu có thể không liên quan chặt chẽ với nhau.
- **AI viết truyện**: AI (Claude của Anthropic, chạy qua server) viết một câu chuyện/đoạn văn mạch lạc, logic có dùng các từ đang học, kèm dịch nghĩa từng câu và 3 câu hỏi đọc hiểu trắc nghiệm có giải thích. Tuỳ chọn: số từ (4–12), trình độ (A2, B1, B2, C1), thể loại (truyện ngắn, đời sống, hội thoại, bài báo, thư, nhật ký), độ dài (~110 / ~180 / ~300 từ) và chủ đề (không bắt buộc). Mỗi tài khoản có số lượt mỗi ngày (mặc định 20, quản trị viên gấp 5). Chỉ dùng được trên sotaytuvung.io.vn khi quản trị viên đã khai báo khoá AI (xem bảng biến của Worker).

Với đoạn văn đã tạo:
- Từ cần học được tô màu. Chạm vào **từ bất kỳ** để xem nghĩa, nghe từ, **nghe cả câu**; từ chưa có trong sổ có nút **Thêm vào sổ**.
- **Đọc cả đoạn** (tô sáng câu đang đọc), **Hiện dịch nghĩa**, **Bài tập điền từ**, **Câu hỏi đọc hiểu** (đoạn AI), **Sao chép**.
- Bảng **Từ vựng trong đoạn** ở cuối.

**Dán văn bản của bạn**: dán bài báo, truyện, bài đọc… (có nút **Dán từ bộ nhớ**, đếm số từ). Bấm **Phân tích & luyện đọc**: ứng dụng giữ nguyên các đoạn, hiện số câu, số từ, thời gian đọc ước tính; tô các từ có trong sổ; đọc mẫu; **dịch máy từng câu** (Google Dịch); bài tập điền từ với các từ trong sổ; chạm từ mới để thêm vào sổ. Có thể **Sửa văn bản** hoặc dán **Văn bản mới**.

## Trò chơi từ vựng (Học → Trò chơi)
| Trò chơi | Phong cách | Cách chơi |
|---|---|---|
| 🃏 **Lật thẻ ghép đôi** | Trí nhớ, nhẹ nhàng | Lật thẻ, ghép từ tiếng Anh với nghĩa. Càng nhanh, càng ít lượt thì càng nhiều điểm. |
| 🌧 **Mưa từ vựng** | Hành động, phản xạ | Nghĩa tiếng Việt rơi xuống. Gõ đúng từ tiếng Anh trước khi chạm đáy. Có 3 mạng, cấp độ tăng dần. |
| 🌸 **Bông hoa từ vựng** | Đoán chữ, suy luận | Đoán từng chữ cái của từ bí ẩn. Mỗi lần đoán sai, hoa rụng một cánh. |
| 🎧 **Nghe & chọn nghĩa** | Luyện nghe | Không nhìn chữ, chỉ nghe máy đọc từ rồi chọn nghĩa đúng trong 4 đáp án. Đúng ngay lần nghe đầu được thưởng điểm. Phím 1–4 để chọn, phím cách để nghe lại. |
| 🧩 **Xếp câu** | Xây câu, ngữ pháp | Các chữ của một câu ví dụ bị xáo trộn. Chạm từng mảnh theo đúng thứ tự để ghép lại câu. Sai thì mảnh đúng vị trí hiện màu xanh; được thử 3 lần. Cần có câu ví dụ trong sổ. |

Điểm cao nhất được lưu trên từng thiết bị.

Thêm từ v1.12:
- **Đúng hay Sai?** (chớp nhoáng · phán đoán): 60 giây, mỗi lượt một từ kèm một nghĩa hoặc một hình; chạm Đúng/Sai (phím ← →). Sai bị trừ 3 giây.
- **Tìm từ ẩn** (quan sát · tìm kiếm): các từ giấu trong bảng chữ cái (ngang, dọc, chéo); gợi ý là nghĩa hoặc hình của từ. Chạm chữ đầu rồi chữ cuối.
- **Hình ảnh bí ẩn** (hình ảnh · suy đoán): hình bị che 16 ô, mở dần; chọn từ đúng trong 4 đáp án. Dùng hình bạn đã gắn ở *Học qua hình ảnh, video*; từ chưa có hình thì tự tìm hình trên Openverse (không lưu vào sổ), không có mạng thì dùng nghĩa làm gợi ý.

## Giới thiệu & hướng dẫn
Bấm nút **?** ở góc trên, hoặc vào **Hướng dẫn** (menu bên trái), hoặc **Cài đặt → Giới thiệu & hướng dẫn**. Ở đó có giới thiệu, các bước bắt đầu, cách dùng từng tính năng, phím tắt và câu hỏi thường gặp.

## Dịch vụ trực tuyến được dùng
| Tính năng | Dịch vụ | Dữ liệu gửi đi |
|---|---|---|
| Kiểm tra ngữ pháp | LanguageTool (api.languagetool.org) | Câu bạn kiểm tra |
| Nhận dạng chữ viết tay | Google Input Tools | Nét chữ trên bảng viết |
| Nói thành chữ | Dịch vụ nhận dạng giọng nói của trình duyệt (Chrome dùng của Google) | Giọng nói khi bấm micro |
| Tra từ điển | Wiktionary tiếng Việt, Free Dictionary API (dictionaryapi.dev); AI: Claude API của Anthropic – gọi từ server | Từ cần tra |
| AI viết truyện (Đọc hiểu) | Claude API của Anthropic, gọi từ server | Các từ được chọn (từ, loại từ, nghĩa ngắn), trình độ, thể loại, chủ đề – không gửi email hay dữ liệu khác |
| Kiểm tra bằng AI (Đặt câu, Hình ảnh) | Claude API của Anthropic, gọi từ server | Câu bạn viết, từ đang học và nghĩa của nó |
| Dịch câu (Dán văn bản của bạn) | Google Dịch (dự phòng MyMemory) | Các câu khi bấm Hiện dịch nghĩa |

Các tính năng này cần có mạng. Nói thành chữ chạy tốt nhất trên Chrome và Edge; một số trình duyệt (ví dụ Firefox) không hỗ trợ. LanguageTool trả thông báo bằng tiếng Anh; ứng dụng dịch sang tiếng Việt theo loại lỗi (khoảng 30 nhóm lỗi thường gặp, các lỗi khác có giải thích chung theo nhóm).

## Nhập / xuất Excel
Vào **Cài đặt → Dữ liệu**:
- **Tải file mẫu**: file `.xlsx` có các cột Từ vựng, Phiên âm, Từ loại, Cấp độ, Nghĩa, Kết hợp từ & cụm từ, Họ từ, Ghi chú & mẹo nhớ, Đồng nghĩa, Trái nghĩa, Từ liên quan, Ví dụ 1–3 kèm dịch và ngữ pháp, Chủ đề, Đánh dấu. Kèm sheet *Hướng dẫn*.
- **Xuất Excel**: toàn bộ sổ từ vựng, kèm trạng thái, số lần học và tỉ lệ đúng.
- **Nhập từ Excel** (`.xlsx`, `.xls`, `.csv`, `.ods`):
  - Từ chưa có sẽ được thêm. Bắt buộc có cột *Từ vựng* và *Nghĩa*.
  - Từ đã có sẽ được cập nhật theo các ô có nội dung. Ô trống giữ nguyên giá trị cũ.
  - File Excel cũ (cột *Ghi chú cách dùng*, chưa có các cột mới) vẫn nhập được. Hình minh hoạ không nằm trong Excel.
- **Tải bản sao lưu (JSON)**: bản đầy đủ, gồm lịch ôn và thống kê.

## Thu âm để so sánh phát âm
Trong chi tiết từ và trên thẻ học, mỗi từ và mỗi câu ví dụ có các nút:
- **🎙 Thu âm**: tự dừng sau 15 giây.
- **Giọng tôi**: phát lại bản thu.
- **So sánh**: phát giọng chuẩn rồi phát giọng bạn.

Bản thu là **tạm thời**, chỉ nằm trong bộ nhớ và mất khi tải lại trang. Không có gì được gửi lên mạng.

## Luyện viết tay
- Trên điện thoại, bảng viết tràn hết chiều ngang màn hình.
- Chọn **số dòng** (1–5) để chỉnh cỡ chữ cho vừa ngón tay.
- Nút **⛶ Toàn màn hình** ẩn các thanh menu để bảng viết lớn nhất.

---

## Cổng kiểm tra người dùng trên server (v1.7, chạy trên Cloudflare từ v1.14)
Mọi yêu cầu tới trang đều đi qua **Cloudflare Worker** `server/worker.js` → `server/gate.js` trước. Người dùng chỉ nhận được mã ứng dụng khi đạt cả 2 điều kiện:
- **(a)** Đăng nhập Google bằng đúng **Client ID của chủ ứng dụng**. Server kiểm tra chữ ký số của Google và trường `aud` của ID token.
- **(b)** Email nằm trong **danh sách được phép**, do quản trị viên quản lý tại trang `/admin`.

Người chưa đăng ký sẽ thấy: *"Bạn chưa đăng ký tài khoản vào ứng dụng… Vui lòng liên hệ: Email…, Zalo…"*. Yêu cầu của họ tự vào mục **Chờ duyệt** của trang quản trị.

Trong ứng dụng có thêm các kiểm tra sau:
- Mã kết nối (Client ID) chỉ được gửi qua `/api/session` cho người đã qua (a) và (b); không có trong mã nguồn ứng dụng, không lưu trên máy người dùng.
- Chỉ kết nối được Google Drive của chính tài khoản đã đăng nhập.

Worker còn có `/api/ai/status`, `/api/ai/story`, `/api/ai/grammar`, `/api/ai/shadow`, `/api/ai/shadow-check` cho **AI viết truyện**, **Kiểm tra bằng AI** và **Shadowing** (chỉ người đã đăng nhập; khoá AI nằm trên server, trình duyệt không thấy; số lượt dùng lưu trong bảng `ai_usage` của D1). Quản trị viên chọn mô hình và người được dùng AI tại `/admin` (xem *Cài đặt AI tại `/admin`* bên dưới).

Worker còn có `/api/dict` và `/api/dict/ai` cho nút **Tra từ điển** (chỉ cho người đã đăng nhập; xem *Tra từ điển*).

**Biến của Worker** (Cloudflare → Workers & Pages → `vocab-app` → Settings → Variables and Secrets; khai ở mục này, không phải mục *Build → Variables and secrets*):

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `GOOGLE_CLIENT_ID` | có | Mã kết nối mặc định: Client ID của chủ ứng dụng (`xxxx.apps.googleusercontent.com`). Quản trị viên có thể thay bằng mã khác tại `/admin`. |
| `ADMIN_EMAILS` | có | Email quản trị, cách nhau bằng dấu phẩy. Luôn được phép dùng và vào `/admin`. |
| `CONTACT_EMAIL`, `CONTACT_ZALO` | nên có | Thông tin liên hệ hiện cho người chưa đăng ký. Bỏ trống thì trang ghi "liên hệ quản trị viên". |
| `ANTHROPIC_API_KEY` | để bật AI | Khoá Claude API (tạo tại console.anthropic.com → API Keys). **Khai báo kiểu Secret** (nút *Add → Secret*), không phải biến thường. Không có thì "AI viết truyện" và "Kiểm tra bằng AI" báo "Quản trị viên chưa bật AI". Tính phí theo số token: với mô hình mặc định khoảng 900–1.700 đ mỗi lần viết truyện, khoảng 500–1.000 đ mỗi lần kiểm tra câu (Sonnet rẻ bằng nửa, Haiku rẻ hơn khoảng 40 lần). |
| `AI_MODEL` | không | Mô hình Claude mặc định khi quản trị viên chưa chọn tại `/admin` (mặc định `claude-opus-5-5`). |
| `AI_DAILY_LIMIT` | không | Số lượt AI mỗi tài khoản mỗi ngày khi quản trị viên chưa đặt tại `/admin` (mặc định 20; quản trị viên gấp 5). |

Danh sách người dùng, yêu cầu chờ duyệt và khoá ký phiên đăng nhập được lưu trong cơ sở dữ liệu **Cloudflare D1** tên `vocabnote` (tự tạo ở lần deploy đầu, các bảng tự tạo khi chạy lần đầu). Phiên đăng nhập là cookie `HttpOnly` có hạn 30 ngày. Khoá hoặc xoá một người có hiệu lực trong khoảng 1 phút.

### Cài đặt AI tại `/admin` (v1.21)

Mục **Trí tuệ nhân tạo (AI)** ở trang `/admin`:
- **Khoá API**: báo đã có hay chưa có `ANTHROPIC_API_KEY` (khoá phải khai báo kiểu **Secret** trên Cloudflare, trang quản trị không bao giờ hiện khoá).
- **Mô hình**: Claude Opus 5.5 (chất lượng cao nhất), Sonnet 5.5 (cân bằng) hoặc Haiku 5.5 (rẻ nhất), kèm giá và chi phí ước tính mỗi lượt. Lựa chọn tại đây được ưu tiên hơn biến `AI_MODEL`.
- **Ai được dùng AI**: *Chỉ người được chọn* (mặc định), *Tất cả người dùng* (trừ người bị chặn riêng) hoặc *Tắt AI* (không ai dùng được, kể cả quản trị viên). Quản trị viên luôn được dùng, trừ khi tắt AI.
- **Số lượt mỗi người mỗi ngày** (0–1000), ưu tiên hơn biến `AI_DAILY_LIMIT`.
- Cột **AI** trong danh sách người dùng: bấm để cho phép / chặn từng người, nút **Hạn mức** đặt số lượt riêng; xem số lượt hôm nay, số lượt và chi phí 30 ngày.
- **Tra từ điển bằng AI** (v1.22): chọn mô hình riêng cho phần AI của Tra từ điển (mặc định Haiku 5.5) và số từ mới mỗi người được tra bằng AI mỗi ngày (mặc định 60).
- Thống kê 30 ngày: tổng lượt, tổng chi phí (USD, quy đổi đồng), chia theo tính năng (viết truyện, kiểm tra câu, tra từ điển) và mô hình.

Dữ liệu nằm trong D1: `ai_users` (quyền và hạn mức riêng từng người), `ai_log` (mỗi lần gọi AI: người dùng, thời điểm, tính năng, mô hình, số token, chi phí USD). Nhật ký chi phí này là nền tảng để sau này tính tiền người dùng. Cài đặt chung lưu trong bảng `config` (`ai_model`, `ai_access`, `ai_limit`, `ai_dict_model`, `ai_dict_limit`). Kết quả tra từ điển lưu trong `dict_cache`.

### Quản lý mã kết nối tại `/admin`
Mục **Mã kết nối Google (Client ID)** của trang quản trị:
- Hiện mã đang dùng ở dạng che (bấm **Hiện mã** / **Sao chép** khi cần) và cho biết mã lấy từ biến `GOOGLE_CLIENT_ID` hay do quản trị viên đặt.
- **Đổi mã kết nối**: dán mã mới → **Kiểm tra mã** → đăng nhập Google bằng chính tài khoản quản trị qua nút dùng mã mới. Chỉ khi đăng nhập thành công (mã đúng và đã khai báo địa chỉ trang trong *Authorized JavaScript origins*) máy chủ mới lưu mã mới vào D1, nhờ vậy không thể lưu nhầm một mã làm mọi người không đăng nhập được.
- **Dùng lại mã mặc định của máy chủ**: bỏ mã đã đặt, quay về biến `GOOGLE_CLIENT_ID`.
- Khẩn cấp (vd không vào được `/admin`): Cloudflare → **Storage & Databases → D1 → vocabnote → Console**, chạy `DELETE FROM config WHERE key IN ('client_id','client_id_meta');` để quay về mã mặc định.

Lưu ý: Client ID không phải mật khẩu. Google luôn để lộ mã này trong cửa sổ đăng nhập. Điều bảo vệ ứng dụng là (1) Google chỉ chấp nhận mã trên các địa chỉ đã khai trong *Authorized JavaScript origins*, và (2) cổng kiểm tra chỉ cho người trong danh sách vào ứng dụng. Đổi sang Client ID của **dự án Google Cloud khác** thì ứng dụng không thấy file dữ liệu cũ (quyền `drive.file` gắn với dự án), nên hãy tạo mã mới trong cùng dự án.

Trang `/admin` có mục **Sao lưu & chuyển danh sách người dùng**: tải danh sách về máy (JSON) để sao lưu, nhập lại từ file hoặc dán nội dung file. Nhập chỉ thêm hoặc cập nhật, không xoá ai.

## Đưa lên mạng (Cloudflare Workers)
1. **Workers & Pages → Create → Import a repository** → chọn kho GitHub `vocab-app`.
   - Tên Worker: `vocab-app` (phải trùng `name` trong `wrangler.jsonc`). Địa chỉ: https://vocab-app.lequang-dng.workers.dev
   - Build command: để trống. Deploy command: `npx wrangler deploy` (mặc định).
   - Cấu hình nằm sẵn trong `wrangler.jsonc`: Wrangler tự chạy `node scripts/build.mjs`, tự tạo cơ sở dữ liệu D1 `vocabnote`.
2. Khai báo các biến ở bảng trên (**Settings → Variables and Secrets**), rồi deploy lại (**Deployments → … → Retry** hoặc đẩy một commit mới).
3. Trong Google Cloud, thêm địa chỉ của Worker (`https://vocab-app.lequang-dng.workers.dev`, và tên miền riêng nếu có) vào **Authorized JavaScript origins** của Client ID.
4. Mở `https://…/admin` bằng tài khoản quản trị để thêm hoặc duyệt người dùng.
5. Tên miền riêng: thêm tên miền vào Cloudflare (đổi nameserver ở nơi mua tên miền), rồi **Worker → Settings → Domains & Routes → Add → Custom domain**.

Địa chỉ `vocab-app.lequang-dng.workers.dev` và các địa chỉ xem trước đã tắt (`workers_dev`, `preview_urls` = `false` trong `wrangler.jsonc`); đổi thành `true` nếu cần thử nghiệm.

Mỗi lần đẩy code lên nhánh `main`, Cloudflare tự build và deploy lại. Nếu thiếu biến, trang sẽ hiện hướng dẫn cấu hình thay vì mở ứng dụng.

## Tạo Google OAuth Client ID (làm 1 lần)
1. Vào https://console.cloud.google.com/ và tạo dự án. Mở **APIs & Services → Library** rồi bật **Google Drive API**.
2. Mở **OAuth consent screen**:
   - Chọn loại *External*.
   - Thêm scope `drive.file`, `openid`, `email`, `profile`.
   - Thêm email người học vào **Test users**, hoặc bấm **Publish app**.
3. Vào **Credentials → Create credentials → OAuth client ID** và chọn loại **Web application**:
   - **Authorized JavaScript origins** (ô trên): thêm địa chỉ site, ví dụ `https://sotaytuvung.io.vn`. Không có dấu `/` ở cuối. Thêm cả `http://localhost:8000` (và `http://localhost:8787` nếu chạy `npm run dev`) khi chạy thử trên máy.
   - **Authorized redirect URIs** (ô dưới): **để trống**.
4. Copy Client ID (dạng `xxxx.apps.googleusercontent.com`) và khai vào biến `GOOGLE_CLIENT_ID` của Worker, hoặc dán vào mục **Mã kết nối Google** ở trang `/admin`. Người dùng không cần làm gì thêm.

> Mọi người dùng cùng một Client ID sẽ có file dữ liệu riêng trên Drive của chính họ. Quyền `drive.file` chỉ cho ứng dụng thấy các file do chính nó tạo.

## Dùng trên điện thoại
Mở địa chỉ site bằng trình duyệt, rồi cài như ứng dụng:
- **Android (Chrome)**: menu ⋮ → **Cài đặt ứng dụng** / **Thêm vào màn hình chính**.
- **iPhone (Safari)**: nút Chia sẻ → **Thêm vào MH chính**.

## Chạy thử trên máy tính
```bash
python3 dev-server.py
```
Sau đó mở http://localhost:8000. Khi chạy cách này, **không có cổng kiểm tra người dùng**: ứng dụng tự nhận ra không có server và chạy như v1.6.

Muốn chạy thử cả cổng kiểm tra (giống trên Cloudflare): tạo file `.dev.vars` (không đưa lên GitHub) chứa `GOOGLE_CLIENT_ID=…` và `ADMIN_EMAILS=…`, rồi chạy `npm install` và `npm run dev`, mở http://localhost:8787.

## Cấu trúc thư mục
```
vocab-app/
├── index.html, styles.css, app.js   giao diện và logic chính
├── visual.js                        học từ vựng qua hình ảnh & video
├── shadow.js                        luyện nói nhại (shadowing): bài thường / AI theo cấp độ, chấm điểm giọng đọc
├── learn.js                         đặt câu, đọc hiểu, trò chơi, hướng dẫn
├── config.js                        cấu hình phía trình duyệt (không chứa Client ID)
├── server/worker.js, server/gate.js cổng kiểm tra người dùng (Cloudflare Worker)
├── server/ai.js                     AI viết đoạn văn luyện đọc + kiểm tra câu bằng AI (Claude API, thư viện @anthropic-ai/sdk)
├── server/dict.js                   tra từ điển: Wiktionary tiếng Việt + Free Dictionary + AI soạn mục từ, lưu đệm D1
├── server/                          xác minh Google ID token, phiên đăng nhập, danh sách người dùng (D1), trang đăng nhập/quản trị
├── wrangler.jsonc, package.json     cấu hình Cloudflare (build, file tĩnh, cơ sở dữ liệu D1)
├── scripts/build.mjs                bước build
├── dev-server.py                    chạy thử trên máy (không có server: không đăng nhập, AI, từ điển Anh–Việt)
├── sw.js, manifest.webmanifest      chạy offline, cài như app
├── vendor/xlsx.full.min.js          thư viện đọc/ghi Excel (SheetJS, Apache-2.0)
└── icons/                           biểu tượng
```
