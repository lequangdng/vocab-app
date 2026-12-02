# VocabNote – Sổ từ vựng tiếng Anh (v1.2)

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
1. Ứng dụng yêu cầu **kết nối Google Drive**. Lần đầu dùng trên một thiết bị, bạn phải nhập **Google OAuth Client ID**.
2. Đăng nhập Google. Ứng dụng tải dữ liệu từ file trên Drive.
3. Trong lúc học:
   - **Tự động đồng bộ**: mỗi thay đổi được gửi lên Drive sau vài giây.
   - Có thể bấm **Đồng bộ** (nút ở góc trên, hoặc trong Cài đặt) bất cứ lúc nào.
   - Tắt tự động đồng bộ tại **Cài đặt → Tự động đồng bộ**.

### Bảo mật Client ID
- Client ID **không nằm trong mã nguồn** trang web.
- Mỗi thiết bị nhập 1 lần. Client ID chỉ được lưu trong bộ nhớ trình duyệt của chính thiết bị đó và hiển thị dạng `••••`.
- Đổi Client ID: **Cài đặt → Google OAuth Client ID**.
- Dùng máy công cộng: học xong bấm **Đăng xuất & xoá dữ liệu trên máy này**. Thao tác này xoá cả Client ID và bản tạm, còn dữ liệu trên Drive vẫn nguyên.

## Nhập / xuất Excel
Vào **Cài đặt → Dữ liệu**:
- **Tải file mẫu**: file `.xlsx` có các cột Từ vựng, Phiên âm, Từ loại, Nghĩa, Ghi chú, Đồng nghĩa, Trái nghĩa, Ví dụ 1–3 kèm dịch, Chủ đề, Đánh dấu. Kèm sheet *Hướng dẫn*.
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
1. Vào https://app.netlify.com/drop rồi kéo **cả thư mục `vocab-app`** vào. Hoặc mở site cũ → **Deploys** → kéo thư mục vào để cập nhật.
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
4. Copy Client ID (dạng `xxxx.apps.googleusercontent.com`) và nhập vào ứng dụng trên từng thiết bị.

> Mọi người dùng cùng một Client ID sẽ có file dữ liệu riêng trên Drive của chính họ. Quyền `drive.file` chỉ cho ứng dụng thấy các file do chính nó tạo.

## Dùng trên điện thoại
Mở địa chỉ site bằng trình duyệt, rồi cài như ứng dụng:
- **Android (Chrome)**: menu ⋮ → **Cài đặt ứng dụng** / **Thêm vào màn hình chính**.
- **iPhone (Safari)**: nút Chia sẻ → **Thêm vào MH chính**.

## Chạy thử trên máy tính
```bash
python3 -m http.server 8000
```
Sau đó mở http://localhost:8000

## Cấu trúc thư mục
```
vocab-app/
├── index.html, styles.css, app.js   giao diện và toàn bộ logic
├── config.js                        email liên hệ ở chân trang (không chứa Client ID)
├── sw.js, manifest.webmanifest      chạy offline, cài như app
├── vendor/xlsx.full.min.js          thư viện đọc/ghi Excel (SheetJS, Apache-2.0)
└── icons/                           biểu tượng
```
