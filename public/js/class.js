// Trang chi tiết lớp (giảng viên): mở điểm danh, danh sách sinh viên, lịch sử buổi
import { requireUser, api } from "./firebase.js";
import { $, esc, renderTopbar, modal, toast, busy, copy, fmtDateTime, fmtTime, pct, rateClass, avatar } from "./ui.js";

const me = await requireUser("teacher");
renderTopbar(me, "classes");
const classId = new URLSearchParams(location.search).get("id");
const app = $("#app");
app.className = "page";

async function load() {
  let c;
  try { c = await api(`/api/classes/${encodeURIComponent(classId)}`); }
  catch (e) {
    app.innerHTML = `<div class="card empty"><div class="icon">🚫</div><h2 style="color:var(--ink)">${esc(e.message)}</h2><p><a href="/teacher">← Về danh sách lớp</a></p></div>`;
    return;
  }
  const total = c.sessions.length;
  const avg = c.roster.length && total ? Math.round(c.roster.reduce((s, r) => s + pct(r.attended, total), 0) / c.roster.length) : 0;

  app.innerHTML = `
    <div class="crumbs"><a href="/teacher">Lớp học</a> / ${esc(c.name)}</div>
    <div class="page-head">
      <div>
        <h1>${esc(c.name)}</h1>
        <p class="muted">${esc(c.subject || "")}</p>
      </div>
      <div class="row">
        <a class="btn btn-ghost" href="/stats?class=${encodeURIComponent(c.id)}">📊 Thống kê (FastAPI)</a>
        <button class="btn btn-ghost" id="btn-csv">⬇ Xuất CSV</button>
        ${c.openSession
          ? `<a class="btn btn-brand btn-lg" href="/present?session=${encodeURIComponent(c.openSession.id)}">▶ Đang điểm danh, mở màn hình chiếu</a>`
          : `<button class="btn btn-brand btn-lg" id="btn-open">＋ Mở điểm danh</button>`}
      </div>
    </div>

    <div class="grid cols-4" style="margin-bottom:16px">
      <div class="tile"><div class="k">Mã lớp</div><div class="v"><span class="code-pill" style="font-size:22px" data-copy="${esc(c.joinCode)}">${esc(c.joinCode)}</span></div><div class="s">Gửi mã này cho sinh viên</div></div>
      <div class="tile"><div class="k">Sinh viên</div><div class="v">${c.roster.length}</div><div class="s">đã tham gia lớp</div></div>
      <div class="tile"><div class="k">Buổi điểm danh</div><div class="v">${total}</div><div class="s">${c.openSession ? "1 buổi đang mở" : "không có buổi đang mở"}</div></div>
      <div class="tile"><div class="k">Chuyên cần TB</div><div class="v">${avg}%</div><div class="s">trên toàn lớp</div></div>
    </div>

    <div class="split">
      <section class="card">
        <div class="card-head"><h2>Danh sách sinh viên</h2><span class="muted small">${c.roster.length} người</span></div>
        ${c.roster.length ? `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Sinh viên</th><th>Có mặt</th><th style="width:34%">Chuyên cần</th></tr></thead>
          <tbody>${c.roster.map((r) => {
            const rate = pct(r.attended, total);
            return `<tr>
              <td><div class="row" style="flex-wrap:nowrap">${avatar(r)}<div style="min-width:0"><b>${esc(r.name)}</b><div class="muted small">${esc(r.email || "")}</div></div></div></td>
              <td>${r.attended}/${total}</td>
              <td><div class="row" style="flex-wrap:nowrap"><div class="bar ${rateClass(rate)}" style="flex:1"><i style="width:${rate}%"></i></div><span class="small" style="width:38px;text-align:right">${rate}%</span></div></td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>` : `<div class="empty"><div class="icon">🧑‍🎓</div>Chưa có sinh viên. Gửi mã lớp <b class="mono">${esc(c.joinCode)}</b> để sinh viên tham gia.</div>`}
      </section>

      <section class="card">
        <div class="card-head"><h2>Các buổi điểm danh</h2></div>
        ${total ? `<div class="list">${c.sessions.map((s, i) => `
          <div class="list-item clickable" data-session="${esc(s.id)}">
            <div style="width:36px;height:36px;border-radius:10px;background:var(--info-soft);color:var(--info);display:grid;place-items:center;font-weight:700">${total - i}</div>
            <div style="flex:1;min-width:0"><b>${fmtDateTime(s.openedAt)}</b><div class="muted small">${s.attendeeCount}/${c.roster.length} có mặt</div></div>
            ${s.status === "open" ? `<span class="chip live">Đang mở</span>` : `<span class="chip">Đã đóng</span>`}
          </div>`).join("")}</div>` : `<div class="empty"><div class="icon">🕘</div>Chưa có buổi nào. Bấm <b>Mở điểm danh</b> khi vào lớp.</div>`}
      </section>
    </div>`;

  app.querySelectorAll("[data-copy]").forEach((el) => (el.onclick = () => copy(el.dataset.copy)));
  app.querySelectorAll("[data-session]").forEach((el) => (el.onclick = () => showSession(el.dataset.session)));
  const open = $("#btn-open");
  if (open) open.onclick = () => openDialog(c);
  $("#btn-csv").onclick = (e) => busy(e.currentTarget, () => downloadCsv(c));
}

function openDialog(c) {
  const m = modal(`
    <div class="modal-head"><h2>Mở điểm danh</h2><button class="x" data-close>×</button></div>
    <p class="muted" style="margin-top:0">Hệ thống sinh <b>mã 6 số</b> để chiếu lên màn hình. Mã tự hết hạn sau thời gian bạn chọn.</p>
    <div class="grid cols-4" id="mins" style="grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0 18px">
      ${[3, 5, 10, 15].map((n) => `<button class="btn ${n === 5 ? "btn-primary" : "btn-ghost"}" data-min="${n}">${n} phút</button>`).join("")}
    </div>
    <div class="row" style="justify-content:flex-end"><button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-brand" id="go">Bắt đầu điểm danh</button></div>`);
  let minutes = 5;
  m.el.querySelectorAll("[data-min]").forEach((b) => (b.onclick = () => {
    minutes = Number(b.dataset.min);
    m.el.querySelectorAll("[data-min]").forEach((x) => (x.className = `btn ${x === b ? "btn-primary" : "btn-ghost"}`));
  }));
  m.el.querySelector("#go").onclick = (e) => busy(e.currentTarget, async () => {
    try {
      const s = await api(`/api/classes/${encodeURIComponent(c.id)}/sessions`, { method: "POST", body: { minutes } });
      location.href = `/present?session=${encodeURIComponent(s.id)}`;
    } catch (err) {
      if (err.status === 409 && err.data?.session) location.href = `/present?session=${encodeURIComponent(err.data.session.id)}`;
      else toast(err.message, "bad");
    }
  });
}

async function showSession(id) {
  const m = modal(`<div class="loading" style="min-height:160px"><div class="spinner"></div></div>`);
  try {
    const s = await api(`/api/sessions/${encodeURIComponent(id)}`);
    m.el.innerHTML = `
      <div class="modal-head"><div><h2>Buổi ${fmtDateTime(s.openedAt)}</h2><div class="muted small">Mã ${esc(s.code)} · ${s.attendees.length}/${s.rosterCount} có mặt</div></div><button class="x" data-close>×</button></div>
      <h3 style="margin:8px 0">✅ Có mặt (${s.attendees.length})</h3>
      <div class="list">${s.attendees.map((a) => `<div class="list-item">${avatar(a)}<div style="flex:1"><b>${esc(a.name)}</b><div class="muted small">${esc(a.email || "")}</div></div><span class="mono small muted">${fmtTime(a.at)}</span></div>`).join("") || `<p class="muted">Không có ai.</p>`}</div>
      <h3 style="margin:16px 0 8px">❌ Vắng (${s.absent.length})</h3>
      <div class="list">${s.absent.map((a) => `<div class="list-item">${avatar(a)}<div><b>${esc(a.name)}</b><div class="muted small">${esc(a.email || "")}</div></div></div>`).join("") || `<p class="muted">Không ai vắng 🎉</p>`}</div>
      ${s.status === "open" ? `<a class="btn btn-brand btn-block" style="margin-top:16px" href="/present?session=${encodeURIComponent(s.id)}">Mở màn hình chiếu</a>` : ""}`;
  } catch (e) { m.el.innerHTML = `<div class="alert bad">${esc(e.message)}</div>`; }
}

async function downloadCsv(c) {
  try {
    const res = await api(`/api/classes/${encodeURIComponent(c.id)}/export.csv`, { raw: true });
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `diem-danh-${c.name}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) { toast(e.message, "bad"); }
}

load();
