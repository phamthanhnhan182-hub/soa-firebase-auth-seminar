import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";

// Config do backend cấp (server.js) -> FE và BE luôn dùng CÙNG một project
import { firebaseConfig, fastapiUrl } from "/firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

const $ = (id) => document.getElementById(id);
const msg = (text, ok = true) => { $("msg").className = ok ? "ok" : "err"; $("msg").textContent = text; };
const show = (obj) => { $("api-result").textContent = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2); };

// Thông báo lỗi Firebase dễ hiểu hơn khi demo
const FRIENDLY = {
  "auth/email-already-in-use": "Email này đã được đăng ký.",
  "auth/invalid-email": "Email không hợp lệ.",
  "auth/weak-password": "Mật khẩu phải từ 6 ký tự.",
  "auth/invalid-credential": "Sai email hoặc mật khẩu.",
  "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ Google.",
  "auth/unauthorized-domain": "Domain này chưa được cho phép. Hãy mở bằng http://localhost:3000 (không dùng 127.0.0.1 hay IP).",
  "auth/operation-not-allowed": "Provider này chưa được bật trong Firebase Console.",
};
const errText = (e) => FRIENDLY[e.code] || e.message;

async function run(btn, fn) {
  btn.disabled = true;
  try { await fn(); } finally { btn.disabled = false; }
}

// 1. Đăng ký Email/Password
$("btn-register").onclick = (e) => run(e.target, async () => {
  try {
    await createUserWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
    msg("Đăng ký thành công (đã tự đăng nhập).");
  } catch (err) { msg("Lỗi đăng ký: " + errText(err), false); }
});

// 2. Đăng nhập Email/Password
$("btn-login").onclick = (e) => run(e.target, async () => {
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
    msg("Đăng nhập thành công.");
  } catch (err) { msg("Lỗi đăng nhập: " + errText(err), false); }
});

// 3. Google Sign-In (popup)
$("btn-google").onclick = (e) => run(e.target, async () => {
  try {
    await signInWithPopup(auth, googleProvider);
    msg("Đăng nhập Google thành công.");
  } catch (err) { msg("Lỗi Google: " + errText(err), false); }
});

// 4. Đăng xuất
$("btn-logout").onclick = async () => { await signOut(auth); msg("Đã đăng xuất."); show("// Kết quả gọi API sẽ hiện ở đây"); };

// 5. Theo dõi trạng thái đăng nhập & lấy ID Token (JWT)
async function refreshTokenBox(user, force = false) {
  const result = await user.getIdTokenResult(force);
  $("token-box").value = result.token;
  $("token-exp").textContent = `(hết hạn lúc ${new Date(result.expirationTime).toLocaleTimeString()})`;
  return result.token;
}

onAuthStateChanged(auth, async (user) => {
  if (!user) { $("user-session").style.display = "none"; $("token-box").value = ""; return; }
  $("user-session").style.display = "block";
  $("user-email").textContent = user.email;
  $("user-uid").textContent = user.uid;
  $("user-provider").textContent = user.providerData.map((p) => p.providerId).join(", ");
  const token = await refreshTokenBox(user);
  console.log("ID Token (Bearer):", token);
});

$("btn-copy").onclick = async () => {
  try { await navigator.clipboard.writeText($("token-box").value); msg("Đã copy token."); }
  catch { $("token-box").select(); msg("Hãy bấm Ctrl+C để copy.", false); }
};

// 6. Gọi backend kèm header Authorization: Bearer <token>
async function callApi(url, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  show(`GET ${url}\n${token ? "Authorization: Bearer " + token.slice(0, 25) + "..." : "(không gửi header Authorization)"}\n\nĐang gọi...`);
  try {
    const res = await fetch(url, { headers });
    const data = await res.json();
    show(`GET ${url}\nHTTP ${res.status} ${res.ok ? "OK" : "UNAUTHORIZED"}\n\n${JSON.stringify(data, null, 2)}`);
  } catch (err) {
    show(`GET ${url}\nKhông kết nối được: ${err.message}\n` +
         (url.startsWith(fastapiUrl) ? "-> Service FastAPI chưa chạy (chạy bằng: docker compose up)." : ""));
  }
}

const validToken = () => auth.currentUser ? refreshTokenBox(auth.currentUser) : null; // tự làm mới nếu sắp hết hạn

$("btn-node").onclick = (e) => run(e.target, async () => callApi("/api/protected", await validToken()));
$("btn-fastapi").onclick = (e) => run(e.target, async () => callApi(`${fastapiUrl}/api/protected`, await validToken()));
$("btn-no-token").onclick = (e) => run(e.target, () => callApi("/api/protected", null));
$("btn-bad-token").onclick = (e) => run(e.target, () => {
  // Sửa 1 ký tự trong phần chữ ký -> chữ ký sai -> backend phải từ chối
  const t = $("token-box").value;
  const tampered = t.slice(0, -5) + (t.at(-5) === "A" ? "B" : "A") + t.slice(-4);
  return callApi("/api/protected", tampered);
});
