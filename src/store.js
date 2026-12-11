// Lưu dữ liệu vào một file JSON (data/db.json) để tắt server mở lại vẫn còn.
// Đủ cho demo; hệ thống thật nên dùng database (Firestore, PostgreSQL...).
const fs = require('fs');
const path = require('path');

const EMPTY = () => ({ classes: [], enrollments: [], sessions: [], attendance: [] });

class Store {
  constructor(file) {
    this.file = file;
    this.db = EMPTY();
    if (file && fs.existsSync(file)) {
      try {
        this.db = { ...EMPTY(), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
      } catch (e) {
        console.warn(`[store] Không đọc được ${file}, bắt đầu dữ liệu mới: ${e.message}`);
      }
    }
  }

  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2));
    fs.renameSync(tmp, this.file); // ghi nguyên tử: không bao giờ để lại file hỏng một nửa
  }
}

module.exports = { Store };
