// Gán vai trò bằng CUSTOM CLAIM của Firebase (cách làm chuẩn trong hệ thống thật).
//   node scripts/set-role.js <email> teacher
//   node scripts/set-role.js <email> student
// Cần file serviceAccountKey.json ở thư mục gốc (Firebase Console -> Project settings
// -> Service accounts -> Generate new private key). File này đã nằm trong .gitignore: KHÔNG commit.
// Sau khi gán, người dùng phải đăng xuất / đăng nhập lại để token mới có claim.
const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const [email, role] = process.argv.slice(2);
if (!email || !['teacher', 'student'].includes(role)) {
  console.error('Cach dung: node scripts/set-role.js <email> <teacher|student>');
  process.exit(1);
}

const keyPath = path.join(__dirname, '..', 'serviceAccountKey.json');
if (!fs.existsSync(keyPath)) {
  console.error('[LOI] Khong thay serviceAccountKey.json o thu muc goc project.');
  console.error('Tai tai: Firebase Console -> Project settings -> Service accounts -> Generate new private key');
  process.exit(1);
}

initializeApp({ credential: cert(require(keyPath)) });

(async () => {
  try {
    const user = await getAuth().getUserByEmail(email);
    await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims || {}), role });
    console.log(`Da gan role="${role}" cho ${email} (uid ${user.uid}). Hay dang xuat va dang nhap lai.`);
  } catch (e) {
    console.error('[LOI]', e.code || '', e.message);
    process.exit(1);
  }
})();
