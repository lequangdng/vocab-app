# VocabNote – Sổ từ vựng tiếng Anh (v1.3)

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
Mỗi lần mở, một khung kết nối hiện lên gồm 2 bước:
1. **Mã Google OAuth Client ID**: ứng dụng đọc mã từ **file Client ID** trên máy (xem bên dưới) và hiển thị ở dạng ẩn `••••`. Có nút 👁 để xem.
2. Bấm **Đưa mã này vào ô kết nối**. Mã được chuyển xuống ô kết nối. Bấm **Kết nối & tải dữ liệu**, đăng nhập Google, ứng dụng tải dữ liệu từ file trên Drive.
3. Trong lúc học:
   - **Tự động đồng bộ**: mỗi thay đổi được gửi lên Drive sau vài giây.
   - Có thể bấm **Đồng bộ** (nút ở góc trên, hoặc trong Cài đặt) bất cứ lúc nào.
   - Tắt tự động đồng bộ tại **Cài đặt → Tự động đồng bộ**.

### File Client ID
Client ID được lưu trong file văn bản **`vocabnote-client-id.txt`** trên máy tính hoặc điện thoại của bạn. Client ID **không** nằm trong mã nguồn trang web và **không** lưu trong trình duyệt: mỗi lần mở, mã được đọc từ file và chỉ giữ trong bộ nhớ cho tới khi đóng trang.

| Thiết bị | Vị trí file | Khi mở ứng dụng |
|---|---|---|
| **Máy tính – Chrome / Edge** | Do bạn **chọn** khi bấm *Tạo file mới* (vd: `Documents`) | Ứng dụng nhớ file đã chọn và **tự đọc lại**. Đôi khi trình duyệt hỏi cho phép đọc (bấm *Mở file Client ID*). |
| **Điện thoại, Firefox, Safari** | Thư mục **Tải về (Download)** | Bấm **Chọn file Client ID…** rồi chọn file này. |

Các thao tác (ở màn hình kết nối hoặc **Cài đặt → File Google OAuth Client ID**):
- **Chọn file Client ID… / Chọn file khác**: dùng một file có sẵn ở bất kỳ đâu.
- **Tạo file mới**: dán Client ID rồi lưu thành file.
- **Sửa mã trong file**: ghi mã mới đè vào file đang dùng. Trên Chrome/Edge máy tính, mã được ghi thẳng vào file; trình duyệt khác thì tải về một file mới.
- **Xoá file**: xoá file khỏi máy (Chrome/Edge máy tính). Trình duyệt khác thì xoá bằng trình quản lý tệp.
- **Quên file này**: ứng dụng không tự đọc file đó nữa, file vẫn còn trên máy.

Cũng có thể mở file bằng Notepad / ứng dụng ghi chú để xem hoặc sửa. Dòng chứa `...apps.googleusercontent.com` là mã Client ID.
Trình duyệt chỉ cho trang web biết **tên file**, không cho biết đường dẫn đầy đủ.

Dùng máy công cộng: học xong bấm **Đăng xuất & xoá dữ liệu trên máy này**. Dữ liệu trên Drive vẫn nguyên. Đừng để lại file Client ID trên máy người khác.

## Tra từ điển vdict.com
Trong **Thêm từ vựng mới**, gõ từ rồi bấm **Tra từ điển**. Ứng dụng hiện nội dung chính của từ trên **vdict.com** (Anh–Việt):
- phiên âm, từ loại, nghĩa tiếng Việt kèm giải thích;
- câu ví dụ kèm bản dịch;
- cụm từ, thành ngữ, lưu ý sử dụng, từ đồng nghĩa và trái nghĩa.

Bấm **+ Nghĩa / + Ví dụ / + Ghi chú** để chèn từng mục, hoặc **Điền tự động** để điền các ô còn trống.

> Trình duyệt không cho trang web đọc trực tiếp vdict.com, nên trang gọi qua đường dẫn `/vdict/…` của chính nó. File **`_redirects`** (đã có sẵn) báo Netlify chuyển tiếp đường dẫn này tới vdict.com. Nếu trang chạy ở nơi khác không hỗ trợ chuyển tiếp, ứng dụng hiện link mở vdict.com và dùng từ điển Anh–Anh dự phòng.

## Phân tích ngữ pháp trong câu ví dụ
Mỗi câu ví dụ có 3 phần: **câu tiếng Anh**, **dịch nghĩa**, **phân tích ngữ pháp**. Phần phân tích ghi các điểm ngữ pháp của từ/cụm từ trong câu: dạng từ, vị trí, cấu trúc đi kèm, thì...
- Nút **✨ Gợi ý** tạo bản nháp tự động dựa trên quy tắc. Bản nháp có thể chưa chính xác, hãy đọc lại và sửa.
- Phần phân tích hiện trong chi tiết từ, trên thẻ học và trong file Excel (cột *Ngữ pháp ví dụ 1–3*).

## Nhập / xuất Excel
Vào **Cài đặt → Dữ liệu**:
- **Tải file mẫu**: file `.xlsx` có các cột Từ vựng, Phiên âm, Từ loại, Nghĩa, Ghi chú, Đồng nghĩa, Trái nghĩa, Ví dụ 1–3 kèm dịch và ngữ pháp, Chủ đề, Đánh dấu. Kèm sheet *Hướng dẫn*.
- **Xuất Excel**: toàn bộ sổ từ vựng, kèm trạng thái, số lần học và tỉ lệ đúng.
- **Nhập từ Excel** (`.xlsx`, `.xls`, `.csv`, `.ods`):
  - Từ chưa có sẽ được thêm. Bắt buộc có cột *Từ vựng* và *Nghĩa*.
  - Từ đã có sẽ được cập nhật theo các ô có nội dung. Ô trống giữ nguyên giá trị cũ.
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

## Đưa lên mạng (Netlify)
1. Vào https://app.netlify.com/drop rồi kéo **cả thư mục `vocab-app`** vào (gồm cả file `_redirects`). Hoặc mở site cũ → **Deploys** → kéo thư mục vào để cập nhật.
2. Ghi lại địa chỉ site, ví dụ `https://ten-site.netlify.app`.

## Tạo Google OAuth Client ID (làm 1 lần)
1. Vào https://console.cloud.google.com/ và tạo dự án. Mở **APIs & Services → Library** rồi bật **Google Drive API**.
2. Mở **OAuth consent screen**:
   - Chọn loại *External*.
   - Thêm scope `drive.file`, `openid`, `email`, `profile`.
   - Thêm email người học vào **Test users**, hoặc bấm **Publish app**.
3. Vào **Credentials → Create credentials → OAuth client ID** và chọn loại **Web application**:
   - **Authorized JavaScript origins** (ô trên): thêm địa chỉ site, ví dụ `https://ten-site.netlify.app`. Không có dấu `/` ở cuối. Thêm cả `http://localhost:8000` nếu chạy thử trên máy.
   - **Authorized redirect URIs** (ô dưới): **để trống**.
4. Copy Client ID (dạng `xxxx.apps.googleusercontent.com`). Mở ứng dụng → **Tạo file mới** → dán mã → lưu thành file. Trên điện thoại, có thể chép file `vocabnote-client-id.txt` từ máy tính sang (Zalo, email, cáp USB…) rồi chọn file đó.

> Mọi người dùng cùng một Client ID sẽ có file dữ liệu riêng trên Drive của chính họ. Quyền `drive.file` chỉ cho ứng dụng thấy các file do chính nó tạo.

## Dùng trên điện thoại
Mở địa chỉ site bằng trình duyệt, rồi cài như ứng dụng:
- **Android (Chrome)**: menu ⋮ → **Cài đặt ứng dụng** / **Thêm vào màn hình chính**.
- **iPhone (Safari)**: nút Chia sẻ → **Thêm vào MH chính**.

## Chạy thử trên máy tính
```bash
python3 dev-server.py
```
Sau đó mở http://localhost:8000. `dev-server.py` có sẵn đường chuyển tiếp `/vdict/` giống Netlify.

## Cấu trúc thư mục
```
vocab-app/
├── index.html, styles.css, app.js   giao diện và toàn bộ logic
├── config.js                        email liên hệ ở chân trang (không chứa Client ID)
├── _redirects                       Netlify: chuyển tiếp /vdict/ → vdict.com (tra từ điển)
├── dev-server.py                    chạy thử trên máy, có chuyển tiếp vdict
├── sw.js, manifest.webmanifest      chạy offline, cài như app
├── vendor/xlsx.full.min.js          thư viện đọc/ghi Excel (SheetJS, Apache-2.0)
└── icons/                           biểu tượng
```
