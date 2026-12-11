// Cấu hình chung cho toàn bộ backend NodeJS.
// Mọi giá trị đều có mặc định để clone về là chạy được; muốn đổi thì tạo file .env (xem .env.example).
const path = require('path');

const list = (v) => (v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyDqoWCCSj0PpGU_y9fKQH_FMPRZHF4e4qc',
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'soa-firebase-demo.firebaseapp.com',
  projectId: process.env.FIREBASE_PROJECT_ID || 'soa-firebase-demo',
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'soa-firebase-demo.firebasestorage.app',
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '588674701737',
  appId: process.env.FIREBASE_APP_ID || '1:588674701737:web:25b17048586de355c44cb8',
};

module.exports = {
  firebaseConfig,
  port: Number(process.env.PORT) || 3000,
  fastapiUrl: process.env.FASTAPI_URL || 'http://localhost:8000',
  // Email được coi là GIẢNG VIÊN (khi tài khoản chưa có custom claim role).
  teacherEmails: list(process.env.TEACHER_EMAILS || 'giangvien@soa-demo.com'),
  // Nguồn web được phép gọi API từ trình duyệt (CORS).
  allowedOrigins: list(process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000'),
  dataFile: process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'db.json'),
  sessionMinutes: { default: 5, min: 1, max: 30 },
};
