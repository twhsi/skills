// Dailyfrog 手機「今日」畫面：給 iPhone 桌面小工具（Widget Web）和手機瀏覽器用。
// 只做日計劃：今天的九宮、現在的時段、下一件有時間的事，點一格就能寫。
// 資料和完整版共用同一份 localStorage（同一個瀏覽器、同一個 App 裡才看得到同一份）。
import { fmtDate, cleanDoc, toggleLine } from "./core.js";
import { localBackend } from "./plugins/storage-local.js";
import { PREFIX } from "./kernel/dom.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SLOTS = [["晨間", "06–09", 6, 9], ["上午", "09–12", 9, 12], ["中午", "12–13", 12, 13], ["下午一", "13–15", 13, 15], ["今日", "", 0, 0], ["下午二", "15–18", 15, 18], ["傍晚", "18–19", 18, 19], ["晚上", "19–21", 19, 21], ["日記", "", 0, 0]];
const ORDER = [0, 1, 2, 3, 5, 6, 7]; // 時間順序
const WD = "日一二三四五六";
const MARK = /^\s*[-*] \[( |x|X)\] ?(.*)$/;
const q = new URLSearchParams(location.search), demo = q.get("demo") === "1";
// 桌面小工具：?w=large（大型）。小工具裡不能打字，只顯示；pb= 下緣留給 Widget Web 工具列的高度（px）。
// ?frame=1 或 #widget：在一般畫面裡畫出大型小工具的外框，方便預覽。
const widget = q.has("w") || location.hash === "#widget", framed = q.get("frame") === "1" || location.hash === "#widget";
if (widget) { document.documentElement.dataset.w = q.get("w") || "large"; const pb = +q.get("pb"); if (q.has("pb") && pb >= 0 && pb <= 120) document.documentElement.style.setProperty("--pb", pb + "px"); }
if (framed) document.documentElement.dataset.frame = "";
let demoDocs = null;

try { const p = localStorage.getItem(PREFIX + "paper"); if (p === "dark" || p === "clean") document.documentElement.dataset.paper = p; } catch { /* 用米紙 */ }
if (demo) $("#full").href = "/dailyfrog?demo=1#/day";

const day = () => fmtDate(new Date());
const key = () => "day:" + day();
function read() {
  if (demoDocs) return cleanDoc(key(), demoDocs[key()] ?? {});
  try { return cleanDoc(key(), JSON.parse(localStorage.getItem(PREFIX + key()) || "{}")); } catch { return cleanDoc(key(), {}); }
}
let saveOk = true;
function write(d) {
  if (demoDocs) { demoDocs[key()] = d; return; }
  try { localBackend.write(key(), d); saveOk = true; } catch { saveOk = false; }
}
const change = (fn) => { const d = read(); fn(d); write(d); };

function nowSlot(h = new Date().getHours()) { return ORDER.find((i) => h >= SLOTS[i][2] && h < SLOTS[i][3]) ?? null; }
/** 今天還沒到的、有寫時間（09:45、9點半不算，只認 HH:MM）的那一行，最早的一件。 */
function nextTimed(d) {
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  let best = null;
  d.c.forEach((t, i) => t.split("\n").forEach((l) => {
    const m = l.match(/(?:^|[^\d])([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/); if (!m) return;
    const at = +m[1] * 60 + +m[2], box = l.match(MARK);
    if (at < mins || (box && box[1] !== " ")) return;
    if (!best || at < best.at) best = { at, line: (box ? box[2] : l).trim(), slot: i };
  }));
  return best;
}
function lines(text) {
  return text.split("\n").map((l, n) => {
    if (!l.trim()) return "";
    const m = l.match(MARK);
    if (m) return `<li class="item ${m[1] === " " ? "" : "x"}"><span class="box" data-line="${n}" role="checkbox" aria-checked="${m[1] !== " "}" aria-label="勾選"></span><span>${esc(m[2])}</span></li>`;
    return `<li><span>${esc(l.replace(/^\s*[-*] /, ""))}</span></li>`;
  }).join("");
}

function draw() {
  const d = read(), dt = new Date(), now = nowSlot(), empty = !d.f && d.c.every((t) => !t.trim());
  $("#date").textContent = `${dt.getMonth() + 1}月${dt.getDate()}日 週${WD[dt.getDay()]}`;
  $("#clock").textContent = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}${demo ? "・示範" : ""}`;
  $("#frog").classList.toggle("done", d.fd);
  $("#frogbox").setAttribute("aria-checked", d.fd);
  $("#frogtext").textContent = d.f || (widget ? "今天的青蛙還沒寫" : "點這裡寫今天的青蛙");
  $("#frogtext").classList.toggle("ph", !d.f);
  const n = nextTimed(d), mins = dt.getHours() * 60 + dt.getMinutes();
  let next = "";
  if (n) { const left = n.at - mins, hm = `${String(Math.floor(n.at / 60)).padStart(2, "0")}:${String(n.at % 60).padStart(2, "0")}`; next = `<b>下一件</b><span class="nl">${esc(n.line)}</span><i>${left < 60 ? (left ? `${left} 分後` : "現在") : `${Math.floor(left / 60)} 小時${left % 60 ? ` ${left % 60} 分` : ""}後`}</i>`; if (!n.line.includes(hm)) next = next.replace("<b>下一件</b>", `<b>下一件 ${hm}</b>`); }
  else if (now !== null) { const past = (l) => { const m = l.match(/(?:^|[^\d])([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/); return m && +m[1] * 60 + +m[2] < mins; };
    const first = d.c[now].split("\n").find((l) => l.trim() && !(l.match(MARK)?.[1] ?? " ").trim() && !past(l)); next = first ? `<b>現在・${SLOTS[now][0]}</b><span class="nl">${esc(first.replace(MARK, "$2"))}</span>` : (() => { const later = ORDER.slice(ORDER.indexOf(now) + 1).find((i) => d.c[i].trim()); if (later === undefined) return `<b>現在・${SLOTS[now][0]}</b><span class="nl ph">${d.c[now].trim() ? "這個時段的事都過了" : "這個時段還沒寫"}</span>`; const l = d.c[later].split("\n").find((x) => x.trim()); return `<b>接下來・${SLOTS[later][0]} ${SLOTS[later][1].slice(0, 2)}:00</b><span class="nl">${esc(l.replace(MARK, "$2"))}</span>`; })(); }
  else next = `<b>${dt.getHours() >= 21 ? "今天辛苦了" : "早安"}</b><span class="nl ph">${dt.getHours() >= 21 ? "寫幾句日記吧" : "06:00 開始晨間"}</span>`;
  $("#next").innerHTML = next;
  $("#grid").innerHTML = [...Array(9).keys()].map((i) => {
    const [name, time] = SLOTS[i], on = i === now, mid = i === 4;
    const label = mid ? `<span>今日</span><small>${dt.getMonth() + 1}/${dt.getDate()}</small>` : `<span>${name}</span>${time ? `<small>${time}</small>` : ""}`;
    const hint = !widget && empty && ((now ?? 0) === i ? "點這裡，一行寫一件事" : i === 8 ? "晚上回來寫幾句" : "");
    return `<button type="button" class="cell ${on ? "now" : ""} ${mid ? "mid" : ""} ${i === 8 ? "diary" : ""}" data-cell="${i}" aria-label="${on ? "現在，" : ""}${name}"><h2>${label}${on ? '<em>現在</em>' : ""}</h2><ul>${lines(d.c[i])}${hint ? `<li class="ph">${hint}</li>` : ""}</ul></button>`;
  }).join("");
  // 寫不下的格子，下緣淡出
  requestAnimationFrame(() => document.querySelectorAll(".cell ul").forEach((u) => u.classList.toggle("more", u.scrollHeight > u.clientHeight + 2)));
}

/* ---------- 編輯 ---------- */
let editing = null; // 0–8 是格子，"f" 是青蛙
const sheet = $("#sheet"), text = $("#text"), frogField = $("#frogfield");
function open(which) {
  editing = which; const d = read(), isFrog = which === "f";
  $("#where").textContent = isFrog ? "今天的青蛙" : which === 4 ? "今日" : `${SLOTS[which][0]}${SLOTS[which][1] ? "　" + SLOTS[which][1] : ""}`;
  frogField.hidden = !isFrog; text.hidden = isFrog; $("#check").hidden = isFrog; $("#prev").hidden = $("#nextcell").hidden = isFrog;
  if (isFrog) frogField.value = d.f; else text.value = d.c[which];
  $("#saved").textContent = "";
  if (!sheet.open) sheet.showModal();
  const f = isFrog ? frogField : text;
  f.focus({ preventScroll: true }); f.setSelectionRange(f.value.length, f.value.length);
}
function close() { if (sheet.open) sheet.close(); editing = null; draw(); }
text.addEventListener("input", () => { const v = text.value, i = editing; change((d) => (d.c[i] = v)); $("#saved").textContent = saveOk ? "已儲存" : "存不進去"; });
frogField.addEventListener("input", () => { const v = frogField.value; change((d) => (d.f = v)); $("#saved").textContent = saveOk ? "已儲存" : "存不進去"; });
frogField.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); close(); } });
$("#done").addEventListener("click", close);
sheet.addEventListener("close", () => { editing = null; draw(); });
sheet.addEventListener("click", (e) => e.target === sheet && close());
const STEP = [0, 1, 2, 3, 4, 5, 6, 7, 8];
$("#prev").addEventListener("click", () => open(STEP[(STEP.indexOf(editing) + 8) % 9]));
$("#nextcell").addEventListener("click", () => open(STEP[(STEP.indexOf(editing) + 1) % 9]));
$("#check").addEventListener("click", () => {
  const v = text.value, at = text.selectionStart, s = v.lastIndexOf("\n", at - 1) + 1, e = v.indexOf("\n", at), end = e < 0 ? v.length : e, line = v.slice(s, end);
  const next = MARK.test(line) ? line.replace(/^(\s*)[-*] \[[ xX]\] ?/, "$1") : "- [ ] " + line;
  text.setRangeText(next, s, end, "end"); text.dispatchEvent(new Event("input")); text.focus();
});
// Enter 在勾選項後面接一個新的勾選項；空的勾選項按 Enter 就結束清單
text.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
  const v = text.value, at = text.selectionStart, s = v.lastIndexOf("\n", at - 1) + 1, line = v.slice(s, at), m = line.match(/^(\s*[-*] \[)[ xX](\] ?)(.*)$/);
  if (!m) return;
  e.preventDefault();
  if (!m[3].trim()) text.setRangeText("", s, at, "end"); else text.setRangeText("\n" + m[1] + " " + m[2], at, text.selectionEnd, "end");
  text.dispatchEvent(new Event("input"));
});

document.addEventListener("click", (e) => {
  if (widget && !framed) return; // 小工具裡點了只會重新整理，不開編輯框
  const box = e.target.closest("[data-line]");
  if (box) { const i = +box.closest("[data-cell]").dataset.cell; change((d) => (d.c[i] = toggleLine(d.c[i], +box.dataset.line))); return draw(); }
  if (e.target.closest("#frogbox")) { change((d) => (d.fd = !d.fd)); return draw(); }
  if (e.target.closest("#frog")) return open("f");
  const c = e.target.closest("[data-cell]"); if (c) open(+c.dataset.cell);
});

// 鍵盤打開時，編輯框貼著鍵盤上緣
const fit = () => document.documentElement.style.setProperty("--vh", (window.visualViewport?.height ?? innerHeight) + "px");
window.visualViewport?.addEventListener("resize", fit); fit();
// 別的分頁（完整版）改了內容；時間往前走；回到畫面
addEventListener("storage", (e) => { if (!editing && (!e.key || e.key.startsWith(PREFIX))) draw(); });
document.addEventListener("visibilitychange", () => document.hidden || editing !== null || draw());
setInterval(() => editing === null && draw(), 30000);

if (demo) {
  const { demoDocs: make } = await import("./demo.js");
  demoDocs = make(day());
}
draw();
