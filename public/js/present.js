// Màn hình chiếu (giảng viên): mã 6 số to, đếm ngược, QR, danh sách điểm danh cập nhật trực tiếp
import { requireUser, api } from "./firebase.js";
import { $, esc, toast, fmtTime, mmss, initials, busy } from "./ui.js";

await requireUser("teacher");
const sessionId = new URLSearchParams(location.search).get("session");
const app = $("#app");
let s = null;
let timer = null;
let poller = null;
const shown = new Set();

// Thư viện QR (tuỳ chọn): lỗi mạng thì chỉ ẩn QR, không ảnh hưởng điểm danh
const qrReady = new Promise((resolve) => {
  const tag = document.createElement("script");
  tag.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
  tag.onload = () => resolve(window.qrcode);
  tag.onerror = () => resolve(null);
  document.head.appendChild(tag);
});

function layout() {
  app.innerHTML = `
    <div class="present-wrap">
      <section class="present-main">
        <div class="row">
          <a class="btn btn-onDark" href="/class?id=${encodeURIComponent(s.classId)}">← Về lớp</a>
          <div class="spacer"></div>
          <span id="status-chip"></span>
        </div>
        <div>
          <div class="p-class">${esc(s.className)}</div>
          <div class="p-title">Mở ứng dụng, đăng nhập và nhập mã:</div>
        </div>
        <div class="digits" id="digits">${s.code.split("").map((d) => `<div class="digit">${d}</div>`).join("")}</div>
        <div class="p-info">
          <div class="qr" id="qr" title="Quét để mở trang điểm danh"></div>
          <div class="stack" style="gap:8px">
            <div class="muted" style="color:#AEB8D8">Thời gian còn lại</div>
            <div class="timer" id="timer">--:--</div>
            <div class="timer-bar"><i id="bar"></i></div>
            <div class="small" style="color:#8E99BF">Trang điểm danh: <span class="mono">${esc(location.host)}/student</span></div>
          </div>
        </div>
        <div class="p-actions">
          <button class="btn btn-danger btn-lg" id="btn-close">■ Kết thúc điểm danh</button>
          <button class="btn btn-onDark btn-lg" id="btn-full">⛶ Toàn màn hình</button>
        </div>
      </section>
      <aside class="present-side">
        <div class="muted" style="color:#AEB8D8">Đã điểm danh</div>
        <div class="big-count" id="count">0<small>/0</small></div>
        <div class="att-list" id="att"></div>
      </aside>
    </div>`;
  $("#btn-close").onclick = (e) => busy(e.currentTarget, closeSession);
  $("#btn-full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  qrReady.then((qrcode) => {
    if (!qrcode) return ($("#qr").hidden = true);
    const qr = qrcode(0, "M");
    qr.addData(`${location.origin}/student?code=${s.code}`);
    qr.make();
    $("#qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  });
}

function renderLive() {
  $("#count").innerHTML = `${s.attendees.length}<small>/${s.rosterCount}</small>`;
  const open = s.status === "open";
  $("#status-chip").innerHTML = open ? `<span class="chip live">Đang nhận điểm danh</span>` : `<span class="chip bad">Đã kết thúc</span>`;
  $("#btn-close").hidden = !open;
  $("#digits").style.opacity = open ? 1 : 0.25;
  // Chỉ thêm người mới vào đầu danh sách (có hiệu ứng)
  const list = $("#att");
  for (const a of s.attendees) {
    if (shown.has(a.uid)) continue;
    shown.add(a.uid);
    const el = document.createElement("div");
    el.className = "att";
    el.innerHTML = `<span class="avatar">${esc(initials(a.name))}</span><div style="min-width:0"><b>${esc(a.name)}</b><div class="small" style="color:#8E99BF">${esc(a.email || "")}</div></div><span class="t">${fmtTime(a.at)}</span>`;
    list.prepend(el);
  }
  const empty = $("#att-empty");
  if (!s.attendees.length && !empty) list.innerHTML = `<div id="att-empty" class="small" style="color:#8E99BF">Chưa có ai. Danh sách sẽ tự cập nhật…</div>`;
  else if (s.attendees.length && empty) empty.remove();
}

function tick() {
  const left = Math.max(0, Math.round((s.expiresAt - Date.now()) / 1000));
  const totalSec = Math.max(1, Math.round((s.expiresAt - s.openedAt) / 1000));
  $("#timer").textContent = s.status === "open" ? mmss(left) : "00:00";
  $("#bar").style.width = `${s.status === "open" ? (left / totalSec) * 100 : 0}%`;
  if (left === 0 && s.status === "open") refresh();
}

// Đồng bộ đồng hồ theo server (máy chiếu có thể lệch giờ so với server)
function load(x) {
  if (x.status === "open") {
    const duration = x.expiresAt - x.openedAt;
    x.expiresAt = Date.now() + x.remainingSeconds * 1000;
    x.openedAt = x.expiresAt - duration;
  }
  return x;
}

async function refresh() {
  try {
    s = load(await api(`/api/sessions/${encodeURIComponent(sessionId)}`));
    renderLive();
    if (s.status !== "open") stopAll();
  } catch (e) {
    if (e.status === 401 || e.status === 403) {
      // Thường gặp khi cùng trình duyệt vừa đăng nhập tài khoản sinh viên ở tab khác
      clearInterval(poller);
      clearInterval(timer);
      $("#status-chip").innerHTML = `<span class="chip bad">Mất quyền giảng viên</span>`;
      toast("Tài khoản trên trình duyệt này không còn là giảng viên (có thể bạn vừa đăng nhập tài khoản khác ở tab khác). Hãy đăng nhập lại.", "bad");
    } else toast(e.message, "bad");
  }
}

function stopAll() {
  clearInterval(poller);
  tick();
}

async function closeSession() {
  try {
    await api(`/api/sessions/${encodeURIComponent(sessionId)}/close`, { method: "POST" });
    await refresh();
    toast(`Đã kết thúc. ${s.attendees.length}/${s.rosterCount} sinh viên có mặt.`, "ok");
  } catch (e) { toast(e.message, "bad"); }
}

try {
  s = load(await api(`/api/sessions/${encodeURIComponent(sessionId)}`));
  layout();
  renderLive();
  timer = setInterval(tick, 1000);
  tick();
  if (s.status === "open") poller = setInterval(refresh, 2000);
} catch (e) {
  document.body.classList.remove("present");
  app.innerHTML = `<div class="page"><div class="card empty"><div class="icon">🚫</div><h2 style="color:var(--ink)">${esc(e.message)}</h2><p><a href="/teacher">← Về danh sách lớp</a></p></div></div>`;
}
