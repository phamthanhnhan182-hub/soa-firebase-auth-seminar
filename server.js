// =====================================================================
//  SEMINAR SOA - FIREBASE AUTHENTICATION
//  Ứng dụng minh họa: HỆ THỐNG ĐIỂM DANH LỚP HỌC (SOA Attend)
//  Backend NodeJS (Express) + phục vụ luôn giao diện web (thư mục public/)
//  Chạy:  npm install   rồi   npm start   ->  mở http://localhost:3000
// =====================================================================
require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const cors = require('cors');
const { initializeApp } = require('firebase-admin/app');

const config = require('./src/config');
const { Store } = require('./src/store');
const { AttendanceService } = require('./src/attendance');
const { verifyFirebaseToken } = require('./src/auth');
const { registerAttendanceRoutes, errorHandler } = require('./src/routes');

// ---------------------------------------------------------------------
// 1. KHỞI TẠO FIREBASE ADMIN SDK
//    verifyIdToken() CHỈ cần projectId: SDK tự tải public key của Google
//    để kiểm tra chữ ký JWT => KHÔNG cần serviceAccountKey.json.
// ---------------------------------------------------------------------
initializeApp({ projectId: config.firebaseConfig.projectId });

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: config.allowedOrigins }));
app.use(express.json({ limit: '50kb' }));

// Client lấy config Firebase từ đây -> FE và BE không bao giờ lệch project
app.get('/firebase-config.js', (req, res) => {
  res.type('application/javascript');
  res.send(
    `export const firebaseConfig = ${JSON.stringify(config.firebaseConfig, null, 2)};\n` +
    `export const fastapiUrl = ${JSON.stringify(config.fastapiUrl)};\n`
  );
});

// Giao diện web (thay cho Live Server)
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// ---------------------------------------------------------------------
// 2. API DEMO TOKEN (giữ cho phần trình bày seminar: 200 / 401)
// ---------------------------------------------------------------------
app.get('/api/public', (req, res) => {
  res.json({ message: 'Đây là dữ liệu công khai, không cần đăng nhập.' });
});

app.get('/api/protected', verifyFirebaseToken, (req, res) => {
  const t = req.token;
  res.json({
    success: true,
    service: 'NodeJS / Express',
    message: 'Thành công! Bạn đã truy cập API bảo mật.',
    user_info: {
      uid: t.uid,
      email: t.email,
      email_verified: t.email_verified,
      sign_in_provider: t.firebase && t.firebase.sign_in_provider,
      role: req.user.role,
      issued_at: new Date(t.iat * 1000).toISOString(),
      expires_at: new Date(t.exp * 1000).toISOString(),
    },
  });
});

app.get('/api/health', (req, res) => res.json({ ok: true, projectId: config.firebaseConfig.projectId }));

// ---------------------------------------------------------------------
// 3. API HỆ THỐNG ĐIỂM DANH
// ---------------------------------------------------------------------
const service = new AttendanceService(new Store(config.dataFile), { sessionMinutes: config.sessionMinutes });
registerAttendanceRoutes(app, service);

app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'API không tồn tại.' }));
app.use(errorHandler);

// ---------------------------------------------------------------------
if (require.main === module) {
  // Express 5 gọi callback này cả khi lỗi (ví dụ cổng bị chiếm)
  app.listen(config.port, (err) => {
    if (err) {
      if (err.code === 'EADDRINUSE') {
        console.error(`[LOI] Cong ${config.port} dang bi chiem. Doi cong: PORT=3001 npm start (PowerShell: $env:PORT=3001; npm start)`);
        process.exit(1);
      }
      throw err;
    }
    console.log('==============================================');
    console.log(' SOA Attend - Firebase Auth Seminar dang chay!');
    console.log(` Mo trinh duyet:   http://localhost:${config.port}`);
    console.log(` Firebase project: ${config.firebaseConfig.projectId}`);
    console.log(` Giang vien:       ${config.teacherEmails.join(', ') || '(chua cau hinh)'}`);
    console.log(' (Nhan Ctrl + C de dung)');
    console.log('==============================================');
  });
}

module.exports = { app, service };
