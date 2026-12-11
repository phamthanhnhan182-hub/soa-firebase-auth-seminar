// Tiện ích giao diện dùng chung
import { logout } from "./firebase.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const initials = (name) => String(name || "?").trim().split(/\s+/).slice(-2).map((w) => w[0]).join("").toUpperCase();

export const fmtTime = (t) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const fmtDateTime = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
export const fmtDate = (t) => new Date(t).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export function toast(text, kind = "") {
  let box = document.getElementById("toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

export function avatar(user) {
  return user.picture
    ? `<span class="avatar"><img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer"></span>`
    : `<span class="avatar">${esc(initials(user.name))}</span>`;
}

// Thanh điều hướng trên cùng
export function renderTopbar(me, active) {
  const links = me.role === "teacher"
    ? [["/teacher", "Lớp học", "classes"], ["/demo", "Token Lab", "demo"]]
    : [["/student", "Điểm danh", "student"], ["/demo", "Token Lab", "demo"]];
  const bar = document.createElement("header");
  bar.className = "topbar";
  bar.innerHTML = `
    <div class="topbar-in">
      <a class="brand" href="${links[0][0]}"><span class="brand-mark">✓</span> SOA Attend</a>
      <nav class="nav">${links.map(([href, label, key]) => `<a href="${href}" class="${key === active ? "active" : ""}">${label}</a>`).join("")}</nav>
      <div class="who">
        ${avatar(me)}
        <span class="who-name" title="${esc(me.email)}">${esc(me.name)}</span>
        <span class="role ${me.role}">${me.role === "teacher" ? "Giảng viên" : "Sinh viên"}</span>
        <button class="btn btn-onDark" id="btn-logout" style="height:34px">Đăng xuất</button>
      </div>
    </div>`;
  document.body.prepend(bar);
  bar.querySelector("#btn-logout").onclick = logout;
}

export function modal(html) {
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal">${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener("click", (e) => { if (e.target === bg || e.target.closest("[data-close]")) close(); });
  document.body.appendChild(bg);
  return { el: bg.querySelector(".modal"), close };
}

// Khoá nút trong lúc chờ API
export async function busy(btn, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" style="width:16px;height:16px;border-width:2px"></span>`;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
}

export const rateClass = (r) => (r >= 80 ? "" : r >= 50 ? "warn" : "bad");

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Đã copy: " + text, "ok"); }
  catch { toast("Không copy được, hãy chép tay: " + text); }
}
