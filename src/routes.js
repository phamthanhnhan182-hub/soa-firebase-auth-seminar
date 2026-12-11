// =====================================================================
//  API ĐIỂM DANH  (mọi route đều cần token, một số cần vai trò giảng viên)
// =====================================================================
const { verifyFirebaseToken, requireRole } = require('./auth');
const { HttpError } = require('./attendance');

function registerAttendanceRoutes(app, service) {
  const auth = verifyFirebaseToken;
  const teacher = requireRole('teacher');
  const student = requireRole('student');

  // Thông tin của chính mình (FE dùng để biết vai trò và chuyển trang)
  app.get('/api/me', auth, (req, res) => res.json(req.user));

  // ---- Lớp học
  app.get('/api/classes', auth, (req, res) => res.json(service.listClasses(req.user)));
  app.post('/api/classes', auth, teacher, (req, res) => res.status(201).json(service.createClass(req.user, req.body)));
  app.post('/api/classes/join', auth, student, (req, res) => res.json(service.joinClass(req.user, req.body)));
  app.get('/api/classes/:id', auth, (req, res) => res.json(service.classDetail(req.user, req.params.id)));

  // ---- Buổi điểm danh (giảng viên)
  app.post('/api/classes/:id/sessions', auth, teacher, (req, res) =>
    res.status(201).json(service.openSession(req.user, req.params.id, req.body)));
  app.get('/api/sessions/:id', auth, teacher, (req, res) => res.json(service.sessionDetail(req.user, req.params.id)));
  app.post('/api/sessions/:id/close', auth, teacher, (req, res) => res.json(service.closeSession(req.user, req.params.id)));

  // ---- Điểm danh (sinh viên)
  app.post('/api/checkin', auth, student, (req, res) => res.status(201).json(service.checkin(req.user, req.body)));
  app.get('/api/me/history', auth, (req, res) => res.json(service.myHistory(req.user)));

  // ---- Xuất dữ liệu: JSON cho service thống kê FastAPI, CSV cho giảng viên
  app.get('/api/classes/:id/export', auth, teacher, (req, res) => res.json(service.exportClass(req.user, req.params.id)));
  app.get('/api/classes/:id/export.csv', auth, teacher, (req, res) => {
    res.type('text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="diem-danh-${req.params.id}.csv"`);
    res.send(service.exportCsv(req.user, req.params.id));
  });
}

// Lỗi nghiệp vụ -> JSON gọn gàng; lỗi lạ -> 500 (không lộ chi tiết)
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message, ...err.extra });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Body không phải JSON hợp lệ.' });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Lỗi máy chủ.' });
}

module.exports = { registerAttendanceRoutes, errorHandler };
