# SOA Attend: Điểm danh lớp học với Firebase Authentication

Seminar SOA, đề tài **Firebase Authentication**: Email/Password · Google Sign-In · JWT verification · Tích hợp NodeJS + FastAPI.

Nhóm áp dụng Firebase Authentication vào một hệ thống thật: **điểm danh lớp học**. Giảng viên chiếu mã 6 số lên màn hình, sinh viên đăng nhập (email hoặc Google) rồi nhập mã. Danh tính sinh viên **lấy từ ID Token do Firebase ký**, nên không ai điểm danh hộ bằng tên người khác được.

```mermaid
flowchart LR
  B["Trình duyệt<br/>Firebase Web SDK"] -- "1. Đăng nhập email / Google" --> F["Firebase Auth<br/>(Google)"]
  F -- "2. ID Token (JWT)" --> B
  B -- "3. Bearer token" --> N["NodeJS / Express :3000<br/>lớp học, điểm danh"]
  B -- "3. cùng Bearer token" --> P["Python / FastAPI :8000<br/>thống kê chuyên cần"]
  P -- "4. chuyển tiếp token" --> N
  N -. "verifyIdToken()" .-> K["Public key của Google"]
  P -. "verify_id_token()" .-> K
```

---

## 🚀 Chạy (2 lệnh)

Yêu cầu: **[Node.js](https://nodejs.org) 22 trở lên** (kiểm tra bằng `node -v`).

```bash
git clone https://github.com/phamthanhnhan182-hub/soa-firebase-auth-seminar.git
cd soa-firebase-auth-seminar
npm install
npm start
```
Mở **http://localhost:3000**. Trên Windows có thể nhấp đúp `run.bat`, trên macOS/Linux chạy `./run.sh`.

Chạy **cả NodeJS lẫn FastAPI** (cần cho trang Thống kê):
```bash
docker compose up --build
```
Hoặc chạy FastAPI bằng tay trong một terminal khác:
```bash
cd fastapi-service
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

> Không cần tạo project Firebase, cũng không cần file key: repo đã cấu hình sẵn project `soa-firebase-demo`.
> Luôn mở bằng **`localhost`**, không dùng `127.0.0.1` hay địa chỉ IP, vì Google Sign-In chỉ chạy trên domain đã được cho phép.

### Tài khoản
| Vai trò | Cách có |
|---|---|
| **Giảng viên** | Đăng ký bằng email **`giangvien@soa-demo.com`** (mật khẩu tuỳ bạn). Muốn thêm email khác thì sửa `TEACHER_EMAILS` trong `.env`, hoặc dùng custom claim (xem bên dưới). |
| **Sinh viên** | Mọi tài khoản khác: đăng ký email hoặc **Tiếp tục với Google**. |

---

## 🎬 Kịch bản demo (≈ 5 phút)

Dùng **2 trình duyệt** (hoặc 1 cửa sổ thường và 1 cửa sổ ẩn danh). Firebase lưu phiên đăng nhập theo trình duyệt, nên 2 tab cùng một trình duyệt sẽ dùng chung một tài khoản.

| # | Ai | Thao tác | Kết quả |
|---|---|---|---|
| 1 | Giảng viên | Đăng ký `giangvien@soa-demo.com` → **Tạo lớp mới** | Lớp có **mã lớp** 6 ký tự |
| 2 | Sinh viên | **Tiếp tục với Google** → nhập mã lớp → **Tham gia** | Lớp hiện trong "Lớp của tôi" |
| 3 | Giảng viên | Vào lớp → **Mở điểm danh** (5 phút) | Màn hình chiếu: mã 6 số, QR, đếm ngược |
| 4 | Sinh viên | Nhập mã 6 số → **Điểm danh ngay** | 🎉 Thành công, tên hiện ngay trên màn hình chiếu |
| 5 | Sinh viên | Nhập lại mã | **409**: đã điểm danh rồi |
| 6 | Sinh viên | Gõ địa chỉ `/teacher` | Bị chuyển về trang sinh viên (API trả **403**) |
| 7 | Giảng viên | **Kết thúc điểm danh** → **Thống kê (FastAPI)** | Service Python tính tỉ lệ chuyên cần, cảnh báo dưới 80% |
| 8 | Giảng viên | **Xuất CSV** | File Excel đọc được, có từng buổi |
| 9 | Ai cũng được | Mở **Token Lab** (`/demo`) | Demo thuần token: 200 / 401 / token giả, gọi cả NodeJS và FastAPI |

Postman: import `postman/Firebase-Auth-Seminar.postman_collection.json`. Folder *Token demo* dùng `{{token}}`. Folder *Hệ thống điểm danh* dùng `{{teacherToken}}` và `{{studentToken}}` (copy token từ Token Lab), chạy từ trên xuống: `classId`, `sessionId`, `code` được tự lưu.

---

## 🔐 Xác thực và phân quyền hoạt động thế nào

1. Trình duyệt đăng nhập bằng **Firebase Web SDK** và nhận **ID Token** (JWT ký RS256, sống 1 giờ, SDK tự làm mới).
2. Mỗi request gửi `Authorization: Bearer <ID Token>`.
3. Backend chạy `verifyIdToken()` (NodeJS) / `verify_id_token()` (Python): kiểm tra chữ ký bằng public key của Google, `aud` = projectId, `iss`, `exp`. Sai thì trả **401**.
4. Vai trò lấy từ token: custom claim `role` nếu có, nếu không thì so email với `TEACHER_EMAILS`. Sai vai trò thì trả **403**.
5. Thông tin người điểm danh (uid, tên, email) **lấy từ token**, không lấy từ dữ liệu client gửi lên.
6. FastAPI gọi NodeJS **chuyển tiếp nguyên token** của người dùng, và NodeJS verify lại lần nữa (zero-trust giữa các service).

**Custom claim (cách chuẩn khi triển khai thật):** tải service account key về đặt tên `serviceAccountKey.json` ở thư mục gốc (file này đã nằm trong `.gitignore`), rồi chạy:
```bash
node scripts/set-role.js ban@gmail.com teacher
```
Sau đó đăng xuất, đăng nhập lại để token mới có claim.

### API chính

| Method | Đường dẫn | Ai gọi được | Ghi chú |
|---|---|---|---|
| GET | `/api/me` | đã đăng nhập | uid, tên, email, provider, role |
| GET / POST | `/api/classes` | GV tạo · ai cũng xem lớp của mình | |
| POST | `/api/classes/join` | sinh viên | `{ joinCode }` |
| GET | `/api/classes/:id` | GV phụ trách / SV trong lớp | SV không thấy mã điểm danh |
| POST | `/api/classes/:id/sessions` | GV phụ trách | `{ minutes: 1–30 }`, mỗi lớp 1 buổi mở · 409 nếu đang mở |
| GET | `/api/sessions/:id` | GV phụ trách | có mặt / vắng |
| POST | `/api/sessions/:id/close` | GV phụ trách | |
| POST | `/api/checkin` | sinh viên trong lớp | `{ code }` · 409 trùng · 429 nếu nhập sai quá 5 lần/phút |
| GET | `/api/classes/:id/export(.csv)` | GV phụ trách | JSON cho FastAPI · CSV cho Excel |
| GET | `:8000/api/stats/classes/:id` | GV phụ trách | **FastAPI**: thống kê chuyên cần |
| GET | `/api/public`, `/api/protected` | – | demo token 200/401 cho seminar |

---

## 📁 Cấu trúc

```
server.js                  Khởi động Express, phục vụ web + API
src/auth.js                verifyFirebaseToken (401) + requireRole (403)
src/attendance.js          Nghiệp vụ điểm danh (không phụ thuộc Express)
src/routes.js              Khai báo API
src/store.js               Lưu dữ liệu vào data/db.json
src/config.js              Cấu hình (Firebase, TEACHER_EMAILS, CORS...)
public/                    Giao diện: index (đăng nhập), teacher, class, present, student, stats, demo
fastapi-service/           Service Python: verify cùng token, thống kê chuyên cần
scripts/set-role.js        Gán vai trò bằng custom claim (cần service account key)
postman/                   Collection test 200/401/403/409
docker-compose.yml         Chạy cả 2 service bằng 1 lệnh
```

## 🔧 Dùng project Firebase của riêng bạn (tuỳ chọn)
1. [Firebase Console](https://console.firebase.google.com) → tạo project → **Authentication → Sign-in method** → bật **Email/Password** và **Google**.
2. **Project settings → Your apps → Web app** → copy `firebaseConfig`.
3. Copy `.env.example` thành `.env`, điền các giá trị → `npm start`.

---

## 💡 Best practices và hạn chế

- **Backend chỉ cần `projectId` để verify token**, không cần `serviceAccountKey.json`. Key chỉ dùng cho tác vụ quản trị (custom claims) và **không bao giờ được commit**.
- `firebaseConfig` (apiKey…) **không phải bí mật**. Bảo mật nằm ở việc backend verify token, cấu hình Authorized domains và CORS (`ALLOWED_ORIGINS`).
- **Đừng tin dữ liệu client gửi lên.** Tên và email người điểm danh lấy từ token đã verify.
- **ID Token sống 1 giờ.** Đăng xuất không vô hiệu hoá token đã phát; muốn chặn ngay thì dùng `revokeRefreshTokens()` kết hợp `checkRevoked`.
- **Chống gian lận trong demo:** mã 6 số hết hạn sau vài phút, mỗi buổi chỉ điểm danh một lần, khoá 1 phút khi nhập sai 5 lần. Nhưng sinh viên vẫn có thể gửi mã cho bạn ở nhà. Hệ thống thật có thể thêm kiểm tra vị trí/Wi-Fi, hoặc đổi mã liên tục.
- **Dữ liệu lưu trong file JSON**, đủ cho demo. Hệ thống thật nên dùng database (Firestore, PostgreSQL).
- Lỗi thường gặp: `auth/unauthorized-domain` (mở bằng IP/127.0.0.1), `auth/operation-not-allowed` (chưa bật provider), `auth/popup-blocked` (trình duyệt chặn popup), client và server lệch `projectId` (`aud` không khớp nên luôn bị 401), cổng 3000 bị chiếm (`$env:PORT=3001; npm start`).
