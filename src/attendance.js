// =====================================================================
//  NGHIỆP VỤ ĐIỂM DANH (không phụ thuộc Express -> dễ test, dễ tái sử dụng)
//  Mọi hàm nhận "user" đã được xác thực từ ID Token (uid, email, name, role).
// =====================================================================
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const now = () => Date.now();
const id = (prefix) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ O/0/I/1 cho dễ đọc
const randomCode = (len, chars) =>
  Array.from(crypto.randomBytes(len), (b) => chars[b % chars.length]).join('');

class AttendanceService {
  constructor(store, { sessionMinutes = { default: 5, min: 1, max: 30 }, clock = now } = {}) {
    this.store = store;
    this.db = store.db;
    this.sessionMinutes = sessionMinutes;
    this.clock = clock;
    this.failedCheckins = new Map(); // uid -> [thời điểm nhập sai mã]
  }

  // ------------------------------------------------------------ helpers
  isOpen(s) {
    return !s.closedAt && this.clock() < s.expiresAt;
  }

  sessionView(s) {
    const open = this.isOpen(s);
    return {
      id: s.id,
      classId: s.classId,
      code: s.code,
      openedAt: s.openedAt,
      expiresAt: s.expiresAt,
      closedAt: s.closedAt || (open ? null : s.expiresAt),
      status: open ? 'open' : 'closed',
      remainingSeconds: open ? Math.max(0, Math.round((s.expiresAt - this.clock()) / 1000)) : 0,
      attendeeCount: this.db.attendance.filter((a) => a.sessionId === s.id).length,
    };
  }

  getClassOr404(classId) {
    const c = this.db.classes.find((x) => x.id === classId);
    if (!c) throw new HttpError(404, 'Không tìm thấy lớp học.');
    return c;
  }

  ownClassOr403(user, classId) {
    const c = this.getClassOr404(classId);
    if (c.teacherUid !== user.uid) throw new HttpError(403, 'Bạn không phải giảng viên phụ trách lớp này.');
    return c;
  }

  isEnrolled(uid, classId) {
    return this.db.enrollments.some((e) => e.uid === uid && e.classId === classId);
  }

  rosterOf(classId) {
    return this.db.enrollments
      .filter((e) => e.classId === classId)
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  sessionsOf(classId) {
    return this.db.sessions.filter((s) => s.classId === classId).sort((a, b) => b.openedAt - a.openedAt);
  }

  // ------------------------------------------------------------ lớp học
  createClass(user, { name, subject } = {}) {
    name = String(name || '').trim();
    subject = String(subject || '').trim();
    if (name.length < 2 || name.length > 80) throw new HttpError(400, 'Tên lớp phải từ 2 đến 80 ký tự.');
    let joinCode;
    do joinCode = randomCode(6, ALNUM);
    while (this.db.classes.some((c) => c.joinCode === joinCode));
    const c = {
      id: id('cls'),
      name,
      subject: subject.slice(0, 40),
      joinCode,
      teacherUid: user.uid,
      teacherName: user.name,
      teacherEmail: user.email,
      createdAt: this.clock(),
    };
    this.db.classes.push(c);
    this.store.save();
    return c;
  }

  classSummary(c, user) {
    const sessions = this.sessionsOf(c.id);
    const open = sessions.find((s) => this.isOpen(s));
    const base = {
      id: c.id,
      name: c.name,
      subject: c.subject,
      teacherName: c.teacherName,
      createdAt: c.createdAt,
      studentCount: this.rosterOf(c.id).length,
      sessionCount: sessions.length,
      openSession: open ? this.sessionView(open) : null,
    };
    if (user.role === 'teacher') return { ...base, joinCode: c.joinCode };
    // Sinh viên KHÔNG được thấy mã điểm danh (mã chỉ hiện trên màn hình giảng viên)
    const attended = this.db.attendance.filter((a) => a.classId === c.id && a.uid === user.uid).length;
    if (open) {
      base.openSession = {
        id: open.id,
        expiresAt: open.expiresAt,
        remainingSeconds: base.openSession.remainingSeconds,
        checkedIn: this.db.attendance.some((a) => a.sessionId === open.id && a.uid === user.uid),
      };
    }
    return { ...base, attended };
  }

  listClasses(user) {
    const classes = user.role === 'teacher'
      ? this.db.classes.filter((c) => c.teacherUid === user.uid)
      : this.db.classes.filter((c) => this.isEnrolled(user.uid, c.id));
    return classes.sort((a, b) => b.createdAt - a.createdAt).map((c) => this.classSummary(c, user));
  }

  classDetail(user, classId) {
    const c = this.getClassOr404(classId);
    if (user.role === 'teacher') {
      this.ownClassOr403(user, classId);
      const sessions = this.sessionsOf(classId).map((s) => this.sessionView(s));
      const roster = this.rosterOf(classId).map((e) => ({
        uid: e.uid,
        name: e.name,
        email: e.email,
        joinedAt: e.joinedAt,
        attended: this.db.attendance.filter((a) => a.classId === classId && a.uid === e.uid).length,
      }));
      return { ...this.classSummary(c, user), sessions, roster };
    }
    if (!this.isEnrolled(user.uid, classId)) throw new HttpError(403, 'Bạn chưa tham gia lớp này.');
    const mine = new Set(this.db.attendance.filter((a) => a.classId === classId && a.uid === user.uid).map((a) => a.sessionId));
    const sessions = this.sessionsOf(classId).map((s) => ({
      id: s.id,
      openedAt: s.openedAt,
      status: this.isOpen(s) ? 'open' : 'closed',
      present: mine.has(s.id),
    }));
    return { ...this.classSummary(c, user), sessions };
  }

  joinClass(user, { joinCode } = {}) {
    if (user.role !== 'student') throw new HttpError(403, 'Chỉ sinh viên mới tham gia lớp bằng mã.');
    const code = String(joinCode || '').trim().toUpperCase();
    const c = this.db.classes.find((x) => x.joinCode === code);
    if (!c) throw new HttpError(404, 'Mã lớp không đúng.');
    if (!this.isEnrolled(user.uid, c.id)) {
      this.db.enrollments.push({ classId: c.id, uid: user.uid, name: user.name, email: user.email, joinedAt: this.clock() });
      this.store.save();
    }
    return this.classSummary(c, user);
  }

  // ------------------------------------------------------------ buổi điểm danh
  openSession(user, classId, { minutes } = {}) {
    this.ownClassOr403(user, classId);
    const m = this.sessionMinutes;
    const mins = Math.min(m.max, Math.max(m.min, Number(minutes) || m.default));
    const current = this.db.sessions.find((s) => s.classId === classId && this.isOpen(s));
    if (current) throw new HttpError(409, 'Lớp này đang có một buổi điểm danh mở.', { session: this.sessionView(current) });
    let code;
    do code = randomCode(6, '0123456789');
    while (this.db.sessions.some((s) => s.code === code && this.isOpen(s)));
    const t = this.clock();
    const s = { id: id('ses'), classId, code, openedAt: t, expiresAt: t + mins * 60_000, closedAt: null, openedBy: user.uid };
    this.db.sessions.push(s);
    this.store.save();
    return this.sessionView(s);
  }

  getSessionOr404(sessionId) {
    const s = this.db.sessions.find((x) => x.id === sessionId);
    if (!s) throw new HttpError(404, 'Không tìm thấy buổi điểm danh.');
    return s;
  }

  sessionDetail(user, sessionId) {
    const s = this.getSessionOr404(sessionId);
    const c = this.ownClassOr403(user, s.classId);
    const attendees = this.db.attendance
      .filter((a) => a.sessionId === s.id)
      .sort((a, b) => a.at - b.at)
      .map(({ uid, name, email, at, provider }) => ({ uid, name, email, at, provider }));
    const present = new Set(attendees.map((a) => a.uid));
    const absent = this.rosterOf(c.id).filter((e) => !present.has(e.uid)).map(({ uid, name, email }) => ({ uid, name, email }));
    return { ...this.sessionView(s), className: c.name, rosterCount: this.rosterOf(c.id).length, attendees, absent };
  }

  closeSession(user, sessionId) {
    const s = this.getSessionOr404(sessionId);
    this.ownClassOr403(user, s.classId);
    if (!s.closedAt) {
      s.closedAt = Math.min(this.clock(), s.expiresAt);
      this.store.save();
    }
    return this.sessionView(s);
  }

  // Chống dò mã: tối đa 5 lần nhập sai trong 1 phút cho mỗi tài khoản
  guardBruteForce(uid) {
    const t = this.clock();
    const recent = (this.failedCheckins.get(uid) || []).filter((x) => t - x < 60_000);
    this.failedCheckins.set(uid, recent);
    if (recent.length >= 5) throw new HttpError(429, 'Bạn nhập sai mã quá nhiều lần. Thử lại sau 1 phút.');
    return () => recent.push(t);
  }

  checkin(user, { code } = {}) {
    if (user.role !== 'student') throw new HttpError(403, 'Chỉ sinh viên mới điểm danh.');
    const markFailed = this.guardBruteForce(user.uid);
    const value = String(code || '').trim();
    if (!/^\d{6}$/.test(value)) {
      markFailed();
      throw new HttpError(400, 'Mã điểm danh gồm 6 chữ số.');
    }
    const s = this.db.sessions.find((x) => x.code === value && this.isOpen(x));
    if (!s) {
      markFailed();
      throw new HttpError(404, 'Mã không đúng hoặc buổi điểm danh đã kết thúc.');
    }
    const c = this.getClassOr404(s.classId);
    if (!this.isEnrolled(user.uid, c.id)) throw new HttpError(403, `Bạn chưa tham gia lớp "${c.name}". Hãy nhập mã lớp trước.`);
    if (this.db.attendance.some((a) => a.sessionId === s.id && a.uid === user.uid)) {
      throw new HttpError(409, 'Bạn đã điểm danh buổi này rồi.');
    }
    const record = { sessionId: s.id, classId: c.id, uid: user.uid, name: user.name, email: user.email, provider: user.provider, at: this.clock() };
    this.db.attendance.push(record);
    this.store.save();
    return { className: c.name, at: record.at, sessionId: s.id };
  }

  // ------------------------------------------------------------ cho service thống kê (FastAPI)
  exportClass(user, classId) {
    const c = this.ownClassOr403(user, classId);
    const sessions = this.sessionsOf(classId).reverse().map((s) => ({
      id: s.id,
      openedAt: s.openedAt,
      status: this.isOpen(s) ? 'open' : 'closed',
      attendees: this.db.attendance.filter((a) => a.sessionId === s.id).map((a) => a.uid),
    }));
    const roster = this.rosterOf(classId).map(({ uid, name, email }) => ({ uid, name, email }));
    return { class: { id: c.id, name: c.name, subject: c.subject }, roster, sessions, exportedAt: this.clock() };
  }

  exportCsv(user, classId) {
    const data = this.exportClass(user, classId);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const fmt = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 16);
    const header = ['Họ tên', 'Email', ...data.sessions.map((s, i) => `Buổi ${i + 1} (${fmt(s.openedAt)})`), 'Có mặt', 'Tỉ lệ'];
    const rows = data.roster.map((st) => {
      const marks = data.sessions.map((s) => (s.attendees.includes(st.uid) ? 'x' : ''));
      const present = marks.filter(Boolean).length;
      const rate = data.sessions.length ? Math.round((present / data.sessions.length) * 100) : 0;
      return [st.name, st.email, ...marks, present, `${rate}%`];
    });
    return '﻿' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  }

  // Lịch sử của chính sinh viên
  myHistory(user) {
    return this.db.attendance
      .filter((a) => a.uid === user.uid)
      .sort((a, b) => b.at - a.at)
      .slice(0, 50)
      .map((a) => ({ at: a.at, className: (this.db.classes.find((c) => c.id === a.classId) || {}).name || '—' }));
  }
}

module.exports = { AttendanceService, HttpError };
