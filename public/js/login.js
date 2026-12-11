import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, updateProfile, onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, googleProvider, api, homeOf } from "./firebase.js";
import { $, $$ } from "./ui.js";

const FRIENDLY = {
  "auth/email-already-in-use": "Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.",
  "auth/invalid-email": "Email không hợp lệ.",
  "auth/weak-password": "Mật khẩu phải từ 6 ký tự.",
  "auth/invalid-credential": "Sai email hoặc mật khẩu.",
  "auth/missing-password": "Bạn chưa nhập mật khẩu.",
  "auth/too-many-requests": "Bạn thử quá nhiều lần, hãy đợi một lát.",
  "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ Google.",
  "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ Google. Hãy cho phép popup rồi thử lại.",
  "auth/unauthorized-domain": "Domain này chưa được phép. Hãy mở bằng http://localhost:3000.",
  "auth/operation-not-allowed": "Phương thức đăng nhập này chưa được bật trong Firebase Console.",
  "auth/network-request-failed": "Mất kết nối mạng.",
};

let mode = "login";
let working = false;
const msg = (text) => { $("#msg").hidden = !text; $("#msg").textContent = text || ""; };

$$(".tabs button").forEach((b) => (b.onclick = () => {
  mode = b.dataset.tab;
  $$(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
  $("#name-field").hidden = mode !== "register";
  $("#submit").textContent = mode === "register" ? "Tạo tài khoản" : "Đăng nhập";
  $("#password").autocomplete = mode === "register" ? "new-password" : "current-password";
  msg("");
}));

async function goHome() {
  const me = await api("/api/me"); // backend verify token và cho biết vai trò
  const next = new URLSearchParams(location.search).get("next");
  location.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : homeOf(me.role));
}

async function run(fn) {
  if (working) return;
  working = true;
  msg("");
  $$("button").forEach((b) => (b.disabled = true));
  try {
    await fn();
    await goHome();
  } catch (e) {
    msg(FRIENDLY[e.code] || e.message);
    $$("button").forEach((b) => (b.disabled = false));
    working = false;
  }
}

$("#form").onsubmit = (e) => {
  e.preventDefault();
  const email = $("#email").value.trim();
  const password = $("#password").value;
  if (mode === "register") {
    const name = $("#name").value.trim();
    if (name.length < 2) return msg("Hãy nhập họ tên (ít nhất 2 ký tự).");
    return run(async () => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await cred.user.getIdToken(true); // lấy token mới để có claim "name"
    });
  }
  return run(() => signInWithEmailAndPassword(auth, email, password));
};

$("#google").onclick = () => run(() => signInWithPopup(auth, googleProvider));

// Đã đăng nhập sẵn -> vào thẳng trang của mình
const stop = onAuthStateChanged(auth, (user) => {
  stop();
  if (user && !working) { working = true; goHome().catch(() => { working = false; }); }
});
