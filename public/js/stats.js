// Trang thống kê: gọi SERVICE THỨ HAI (Python/FastAPI) bằng CÙNG một ID Token
import { requireUser, api, fastapiUrl } from "./firebase.js";
import { $, esc, renderTopbar, fmtDate, rateClass, avatar } from "./ui.js";

const me = await requireUser("teacher");
renderTopbar(me, "classes");
const classId = new URLSearchParams(location.search).get("class");
const app = $("#app");
app.className = "page";

function header(name) {
  return `
    <div class="crumbs"><a href="/teacher">Lớp học</a> / <a href="/class?id=${encodeURIComponent(classId)}">${esc(name || "Lớp")}</a> / Thống kê</div>
    <div class="page-head">
      <div><h1>Thống kê chuyên cần</h1>
        <p class="muted">Dữ liệu do <b>FastAPI service</b> (${esc(fastapiUrl)}) tính. Trình duyệt gửi cùng một ID Token sang service Python,
        service tự verify token rồi gọi NodeJS lấy dữ liệu, vẫn kèm token đó.</p></div>
    </div>`;
}

try {
  const d = await api(`/api/stats/classes/${encodeURIComponent(classId)}`, { base: fastapiUrl });
  const sum = d.summary;
  const maxBar = Math.max(1, ...d.sessions.map((s) => s.present));
  app.innerHTML = `
    ${header(d.class.name)}
    <div class="grid cols-4" style="margin-bottom:16px">
      <div class="tile"><div class="k">Sinh viên</div><div class="v">${sum.students}</div><div class="s">trong lớp</div></div>
      <div class="tile"><div class="k">Số buổi</div><div class="v">${sum.sessions}</div><div class="s">đã điểm danh</div></div>
      <div class="tile"><div class="k">Chuyên cần TB</div><div class="v">${sum.averageRate}%</div><div class="s">toàn lớp</div></div>
      <div class="tile"><div class="k">Dưới ${sum.threshold}%</div><div class="v" style="color:${sum.atRisk ? "var(--bad)" : "inherit"}">${sum.atRisk}</div><div class="s">sinh viên cần nhắc nhở</div></div>
    </div>
    <div class="split">
      <section class="card">
        <div class="card-head"><h2>Từng sinh viên</h2><span class="chip">Sắp xếp theo tỉ lệ tăng dần</span></div>
        ${d.students.length ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Sinh viên</th><th>Có mặt</th><th>Vắng</th><th style="width:30%">Tỉ lệ</th></tr></thead>
          <tbody>${d.students.map((s) => `
            <tr>
              <td><div class="row" style="flex-wrap:nowrap">${avatar(s)}<div style="min-width:0"><b>${esc(s.name)}</b><div class="muted small">${esc(s.email || "")}</div></div></div></td>
              <td>${s.present}</td><td>${s.absent}</td>
              <td><div class="row" style="flex-wrap:nowrap"><div class="bar ${rateClass(s.rate)}" style="flex:1"><i style="width:${s.rate}%"></i></div>
                <span class="small" style="width:40px;text-align:right">${s.rate}%</span>${s.atRisk ? `<span class="chip bad">Cảnh báo</span>` : ""}</div></td>
            </tr>`).join("")}</tbody></table></div>` : `<div class="empty">Chưa có sinh viên.</div>`}
      </section>
      <section class="card">
        <div class="card-head"><h2>Số người có mặt theo buổi</h2></div>
        ${d.sessions.length ? `<div class="chart">${d.sessions.map((s, i) => `
          <div class="col" title="${fmtDate(s.openedAt)}: ${s.present}/${sum.students}">
            <div class="colbar" style="height:${(s.present / maxBar) * 85}%"><span>${s.present}</span></div>
            <div class="lbl">B${i + 1}</div>
          </div>`).join("")}</div>` : `<div class="empty">Chưa có buổi nào.</div>`}
        <p class="muted small" style="margin-bottom:0">Tính lúc ${new Date(d.generatedAt).toLocaleTimeString("vi-VN")} bởi <span class="mono">${esc(d.service)}</span></p>
      </section>
    </div>`;
} catch (e) {
  const down = e.status === 0;
  app.innerHTML = `
    ${header()}
    <div class="card" style="max-width:640px">
      <h2>${down ? "Chưa kết nối được FastAPI service" : "Không lấy được thống kê"}</h2>
      <div class="alert ${down ? "warn" : "bad"}" style="margin:12px 0">${esc(down ? `Không gọi được ${fastapiUrl}.` : e.message)}</div>
      ${down ? `<p>Service thống kê viết bằng Python, cần chạy riêng. Chọn một cách:</p>
        <pre class="code">docker compose up --build

# hoặc chạy tay
cd fastapi-service
python -m venv .venv
.venv\\Scripts\\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000</pre>` : ""}
      <a class="btn btn-ghost" href="/class?id=${encodeURIComponent(classId)}" style="margin-top:12px">← Về lớp</a>
    </div>`;
}
