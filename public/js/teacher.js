// Trang giảng viên: danh sách lớp + tạo lớp
import { requireUser, api } from "./firebase.js";
import { $, esc, renderTopbar, modal, toast, busy, copy, fmtDate } from "./ui.js";

const me = await requireUser("teacher");
renderTopbar(me, "classes");

const app = $("#app");
app.className = "page";
app.innerHTML = `
  <div class="page-head">
    <div>
      <h1>Lớp học của tôi</h1>
      <p class="muted">Tạo lớp, gửi mã lớp cho sinh viên, rồi mở điểm danh mỗi buổi học.</p>
    </div>
    <button class="btn btn-brand btn-lg" id="btn-new">＋ Tạo lớp mới</button>
  </div>
  <div id="list" class="grid cols-3"></div>`;

function card(c) {
  return `
    <a class="card link" href="/class?id=${encodeURIComponent(c.id)}">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div style="min-width:0">
          <h2 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.name)}</h2>
          <div class="muted small">${esc(c.subject || "Chưa có mã môn")} · tạo ngày ${fmtDate(c.createdAt)}</div>
        </div>
        ${c.openSession ? `<span class="chip live">Đang điểm danh</span>` : ""}
      </div>
      <div class="row" style="margin-top:18px;gap:22px">
        <div><div class="muted small">Sinh viên</div><b style="font-size:22px">${c.studentCount}</b></div>
        <div><div class="muted small">Buổi đã điểm danh</div><b style="font-size:22px">${c.sessionCount}</b></div>
        <div class="spacer"></div>
        <div style="text-align:right"><div class="muted small">Mã lớp</div><span class="code-pill" data-copy="${esc(c.joinCode)}" title="Bấm để copy">${esc(c.joinCode)}</span></div>
      </div>
    </a>`;
}

async function load() {
  const classes = await api("/api/classes");
  $("#list").innerHTML = classes.length
    ? classes.map(card).join("")
    : `<div class="card empty" style="grid-column:1/-1"><div class="icon">📚</div>
        <h2 style="color:var(--ink)">Chưa có lớp nào</h2>
        <p>Bấm <b>Tạo lớp mới</b> để bắt đầu. Sau đó gửi mã lớp cho sinh viên tham gia.</p></div>`;
}

$("#list").addEventListener("click", (e) => {
  const pill = e.target.closest("[data-copy]");
  if (pill) { e.preventDefault(); copy(pill.dataset.copy); }
});

$("#btn-new").onclick = () => {
  const m = modal(`
    <div class="modal-head"><h2>Tạo lớp mới</h2><button class="x" data-close>×</button></div>
    <form class="stack" id="f">
      <label class="field">Tên lớp<input class="input" name="name" required maxlength="80" placeholder="Kiến trúc hướng dịch vụ" autofocus></label>
      <label class="field">Mã môn / nhóm (tuỳ chọn)<input class="input" name="subject" maxlength="40" placeholder="503111 - Nhóm 01"></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="ok">Tạo lớp</button></div>
    </form>`);
  m.el.querySelector("#f").onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    busy(m.el.querySelector("#ok"), async () => {
      try {
        const c = await api("/api/classes", { method: "POST", body: { name: f.get("name"), subject: f.get("subject") } });
        m.close();
        toast(`Đã tạo lớp "${c.name}". Mã lớp: ${c.joinCode}`, "ok");
        load();
      } catch (err) { toast(err.message, "bad"); }
    });
  };
};

load().catch((e) => toast(e.message, "bad"));
