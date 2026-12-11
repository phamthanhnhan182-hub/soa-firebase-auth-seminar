// Trang sinh viên: điểm danh bằng mã 6 số, tham gia lớp, lịch sử
import { requireUser, api } from "./firebase.js";
import { $, esc, renderTopbar, toast, busy, fmtDateTime, pct, rateClass, mmss } from "./ui.js";

const me = await requireUser("student");
renderTopbar(me, "student");
const app = $("#app");
app.className = "page";
const prefill = (new URLSearchParams(location.search).get("code") || "").replace(/\D/g, "").slice(0, 6);

app.innerHTML = `
  <div class="page-head">
    <div><h1>Xin chào, ${esc(me.name)} 👋</h1><p class="muted">Đăng nhập bằng ${me.provider === "google.com" ? "Google" : "email"} · ${esc(me.email || "")}</p></div>
  </div>
  <div class="split">
    <div class="stack">
      <section class="card checkin-hero">
        <h2>Điểm danh</h2>
        <p class="muted" style="margin:4px 0 16px">Nhập mã 6 số giảng viên đang chiếu trên màn hình.</p>
        <form id="f-checkin" class="stack" autocomplete="off">
          <input class="input code" id="code" inputmode="numeric" maxlength="6" placeholder="••••••" value="${prefill}" aria-label="Mã điểm danh" />
          <button class="btn btn-brand btn-lg btn-block" id="btn-checkin">Điểm danh ngay</button>
        </form>
        <div id="checkin-result" style="margin-top:14px"></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Lớp của tôi</h2><span class="muted small" id="class-count"></span></div>
        <div id="classes"><div class="loading" style="min-height:120px"><div class="spinner"></div></div></div>
      </section>
    </div>
    <div class="stack">
      <section class="card">
        <h2>Tham gia lớp mới</h2>
        <p class="muted small" style="margin:4px 0 12px">Giảng viên sẽ gửi cho bạn mã lớp gồm 6 ký tự.</p>
        <form id="f-join" class="row" style="flex-wrap:nowrap">
          <input class="input mono" id="join" maxlength="6" placeholder="VD: K7Q2MX" style="text-transform:uppercase;letter-spacing:.15em" />
          <button class="btn btn-primary" id="btn-join">Tham gia</button>
        </form>
      </section>
      <section class="card">
        <div class="card-head"><h2>Lịch sử điểm danh</h2></div>
        <div id="history" class="list"></div>
      </section>
    </div>
  </div>`;

function classCard(c) {
  const rate = pct(c.attended, c.sessionCount);
  const live = c.openSession;
  return `
    <div class="list-item" style="align-items:flex-start">
      <div style="flex:1;min-width:0">
        <div class="row" style="gap:8px"><b>${esc(c.name)}</b>
          ${live ? (live.checkedIn ? `<span class="chip ok">✓ Đã điểm danh buổi này</span>` : `<span class="chip live">Đang mở điểm danh · còn ${mmss(live.remainingSeconds)}</span>`) : ""}
        </div>
        <div class="muted small">${esc(c.subject || "")} · GV ${esc(c.teacherName)}</div>
        <div class="row" style="margin-top:8px;flex-wrap:nowrap">
          <div class="bar ${rateClass(rate)}" style="flex:1"><i style="width:${rate}%"></i></div>
          <span class="small muted" style="white-space:nowrap">${c.attended}/${c.sessionCount} buổi · ${rate}%</span>
        </div>
      </div>
    </div>`;
}

async function loadClasses() {
  const classes = await api("/api/classes");
  $("#class-count").textContent = `${classes.length} lớp`;
  $("#classes").innerHTML = classes.length
    ? `<div class="list">${classes.map(classCard).join("")}</div>`
    : `<div class="empty"><div class="icon">🎒</div>Bạn chưa tham gia lớp nào.<br>Nhập <b>mã lớp</b> ở khung bên phải.</div>`;
}

async function loadHistory() {
  const h = await api("/api/me/history");
  $("#history").innerHTML = h.length
    ? h.map((x) => `<div class="list-item"><span class="chip ok">✓</span><div style="flex:1;min-width:0"><b>${esc(x.className)}</b><div class="muted small">${fmtDateTime(x.at)}</div></div></div>`).join("")
    : `<div class="empty" style="padding:20px">Chưa có lượt điểm danh nào.</div>`;
}

const codeInput = $("#code");
codeInput.addEventListener("input", () => { codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6); });

$("#f-checkin").onsubmit = (e) => {
  e.preventDefault();
  const code = codeInput.value;
  const out = $("#checkin-result");
  if (code.length !== 6) { out.innerHTML = `<div class="alert bad">Mã gồm đúng 6 chữ số.</div>`; return; }
  busy($("#btn-checkin"), async () => {
    try {
      const r = await api("/api/checkin", { method: "POST", body: { code } });
      out.innerHTML = `<div class="alert ok" style="display:block"><div class="success-burst"><div class="big">🎉</div>
        <b>Điểm danh thành công!</b><div>${esc(r.className)} · ${fmtDateTime(r.at)}</div></div></div>`;
      codeInput.value = "";
      history.replaceState(null, "", "/student");
      loadClasses(); loadHistory();
    } catch (err) {
      const kind = err.status === 409 ? "info" : "bad";
      out.innerHTML = `<div class="alert ${kind}">${err.status === 409 ? "ℹ️" : "⚠️"} ${esc(err.message)}</div>`;
    }
  });
};

$("#f-join").onsubmit = (e) => {
  e.preventDefault();
  const joinCode = $("#join").value.trim().toUpperCase();
  if (joinCode.length !== 6) return toast("Mã lớp gồm 6 ký tự.", "bad");
  busy($("#btn-join"), async () => {
    try {
      const c = await api("/api/classes/join", { method: "POST", body: { joinCode } });
      toast(`Đã tham gia lớp "${c.name}"`, "ok");
      $("#join").value = "";
      loadClasses();
    } catch (err) { toast(err.message, "bad"); }
  });
};

loadClasses().catch((e) => toast(e.message, "bad"));
loadHistory().catch(() => {});
setInterval(() => { if (!document.hidden) loadClasses().catch(() => {}); }, 15000);
if (prefill.length === 6) codeInput.focus();
