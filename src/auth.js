// =====================================================================
//  XÁC THỰC + PHÂN QUYỀN
//  - verifyFirebaseToken: kiểm tra ID Token (JWT) do Firebase cấp  -> 401 nếu sai
//  - requireRole('teacher'): kiểm tra vai trò của người dùng        -> 403 nếu sai
// =====================================================================
const { getAuth } = require('firebase-admin/auth');
const config = require('./config');

const ERROR_MESSAGES = {
  'auth/id-token-expired': 'Token đã hết hạn (ID Token chỉ sống 1 giờ). Hãy lấy token mới.',
  'auth/argument-error': 'Token sai định dạng (không phải JWT hợp lệ).',
  'auth/invalid-id-token': 'Token không hợp lệ (sai chữ ký / sai project / bị sửa).',
};

// Vai trò lấy từ custom claim "role" (đặt bằng scripts/set-role.js).
// Nếu chưa có claim thì dựa vào danh sách TEACHER_EMAILS trong cấu hình.
function roleOf(decoded) {
  if (decoded.role === 'teacher' || decoded.role === 'student') return decoded.role;
  const email = (decoded.email || '').toLowerCase();
  return config.teacherEmails.includes(email) ? 'teacher' : 'student';
}

// Thông tin người dùng gọn gàng, LẤY TỪ TOKEN (client không tự khai được)
function userFromToken(decoded) {
  return {
    uid: decoded.uid,
    email: decoded.email || null,
    name: decoded.name || (decoded.email ? decoded.email.split('@')[0] : 'Người dùng'),
    picture: decoded.picture || null,
    provider: decoded.firebase && decoded.firebase.sign_in_provider,
    role: roleOf(decoded),
    tokenExp: decoded.exp,
  };
}

async function verifyFirebaseToken(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Truy cập bị từ chối: thiếu header "Authorization: Bearer <token>".',
    });
  }
  const idToken = header.slice('Bearer '.length).trim();
  try {
    req.token = await getAuth().verifyIdToken(idToken);
    req.user = userFromToken(req.token);
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: ERROR_MESSAGES[error.code] || 'Token không hợp lệ hoặc đã hết hạn!',
      error_code: error.code,
    });
  }
}

const requireRole = (role) => (req, res, next) => {
  if (req.user && req.user.role === role) return next();
  return res.status(403).json({
    success: false,
    message: role === 'teacher'
      ? 'Bạn đã đăng nhập nhưng không phải giảng viên nên không có quyền làm việc này.'
      : `Chức năng này chỉ dành cho vai trò "${role}".`,
    your_role: req.user && req.user.role,
  });
};

module.exports = { verifyFirebaseToken, requireRole, roleOf, userFromToken };
