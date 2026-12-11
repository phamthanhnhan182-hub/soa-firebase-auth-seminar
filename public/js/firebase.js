// =====================================================================
//  Firebase Web SDK + hàm gọi API dùng chung cho mọi trang
// =====================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut, GoogleAuthProvider,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
// Config do backend cấp -> client và server luôn dùng CÙNG một Firebase project
import { firebaseConfig, fastapiUrl } from "/firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
export { fastapiUrl };

export class ApiError extends Error {
  constructor(status, message, data) { super(message); this.status = status; this.data = data; }
}

// Gọi API kèm "Authorization: Bearer <ID Token>".
// getIdToken() trả token đang có, SDK tự làm mới khi token sắp hết hạn (1 giờ).
export async function api(path, { method = "GET", body, base = "", raw = false } = {}) {
  const user = auth.currentUser;
  const headers = {};
  if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(0, "Không kết nối được tới máy chủ.", null);
  }
  if (raw && res.ok) return res;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && (data.message || data.detail)) || `Lỗi ${res.status}`;
    throw new ApiError(res.status, typeof msg === "string" ? msg : JSON.stringify(msg), data);
  }
  return data;
}

export const homeOf = (role) => (role === "teacher" ? "/teacher" : "/student");

// Bảo vệ trang: chưa đăng nhập -> về trang đăng nhập; sai vai trò -> về trang của mình.
export function requireUser(role) {
  return new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, async (user) => {
      stop();
      if (!user) return location.replace("/?next=" + encodeURIComponent(location.pathname + location.search));
      try {
        const me = await api("/api/me");
        if (role && me.role !== role) return location.replace(homeOf(me.role));
        resolve(me);
      } catch (e) {
        document.body.innerHTML = `<div class="loading"><div class="card" style="max-width:460px">
          <h2>Không tải được thông tin tài khoản</h2><p class="muted">${e.message}</p>
          <button class="btn btn-primary" onclick="location.reload()">Thử lại</button></div></div>`;
      }
    });
  });
}

export async function logout() {
  await signOut(auth);
  location.replace("/");
}
