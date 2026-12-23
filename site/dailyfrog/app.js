// Dailyfrog Web 獨立版。沒有帳號、沒有伺服器：所有內容只存在使用者自己的瀏覽器。
import { fmtDate, addDays, isoWeek, weekStart, shiftWeek, childAddrs, parentAddr, cleanDoc, readBackup, toggleLine, treeMarkdown, KEY } from "./core.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const FROG = '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#frog"/></svg>';
const PREFIX = "dailyfrog-web:v1:";
const demo = new URLSearchParams(location.search).get("demo") === "1";
const narrow = matchMedia("(max-width: 860px)");

const SLOTS = [["晨間", "06–09"], ["上午", "09–12"], ["中午", "12–13"], ["下午一", "13–15"], ["今日", ""], ["下午二", "15–18"], ["傍晚", "18–19"], ["晚上", "19–21"], ["日記", "自由書寫"]];
const DOMAINS = { "1": "本週最重要的事", "1.6": "健康", "1.3": "工作", "1.7": "財務", "1.2": "家庭", "1.4": "社群", "1.5": "內在", "1.1": "學習", "1.8": "休閒" };
const AGES = { "1": "百年人生", "1.1": "0–19 歲", "1.2": "20–29 歲", "1.3": "30–39 歲", "1.4": "40–49 歲", "1.5": "50–59 歲", "1.6": "60–69 歲", "1.7": "70–79 歲", "1.8": "80–100 歲" };
const SIX = ["我的收件匣清空了嗎？", "我留下了哪些值得記住的生命片段？", "下週最重要的專案與行動是什麼？", "我的行動是否正在實現年度目標？", "這一週是否讓我更接近理想人生？", "我與重要的人，關係是否更加深厚？"];
const STRINGS = ["一弦", "二弦", "三弦", "四弦", "五弦", "六弦"];
const CHAPTERS = [["day", "日"], ["week", "週"], ["project", "專案"], ["year", "年"], ["life", "百年"]];
const WD = "日一二三四五六";

/* ---------- 儲存 ---------- */
const docs = new Map();
let failed = false;
function load() {
  docs.clear();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k.startsWith(PREFIX)) continue;
    const key = k.slice(PREFIX.length);
    if (KEY.test(key)) try { docs.set(key, cleanDoc(key, JSON.parse(localStorage.getItem(k)))); } catch { /* 壞掉的一頁不影響其他頁，原始資料留著不動 */ }
  }
}
function put(key, doc) {
  if (doc) docs.set(key, doc); else docs.delete(key);
  if (demo) return;
  try {
    if (doc) localStorage.setItem(PREFIX + key, JSON.stringify(doc)); else localStorage.removeItem(PREFIX + key);
    failed = false;
  } catch { failed = true; }
  status();
}
function status() {
  const el = $("#status");
  el.className = "status" + (failed ? " bad" : "");
  el.textContent = failed ? "存不進去，請先下載備份" : demo ? "示範，不會保存" : "已存在這個瀏覽器";
}
const get = (key) => docs.get(key) ?? cleanDoc(key, {});

const undos = [];
let typing = "";
/** 改一頁。tag 相同的連續打字合併成一次復原。 */
function change(key, fn, tag = "") {
  if (!tag || tag !== typing) { undos.push([[key, docs.get(key)]]); if (undos.length > 100) undos.shift(); }
  typing = tag;
  const next = structuredClone(get(key));
  fn(next);
  put(key, next);
}
function undo() {
  const step = undos.pop();
  if (!step) return toast("沒有可以復原的動作");
  typing = "";
  for (const [key, doc] of step) put(key, doc);
  if (ui.ch === "project" && !docs.has("board:" + ui.id)) ui.id = boards()[0]?.[0].slice(6);
  render(); $(`[data-hit="${ui.sel}"]`)?.focus(); toast("已復原");
}

/* ---------- 目前位置（寫在網址 # 後面，上一頁可以返回） ---------- */
const today = () => fmtDate(new Date());
const ui = { ch: "day", id: today(), page: "review", root: "1", sel: "4", all: false, open: false };
let shownToday = today();
const boards = () => [...docs].filter(([k]) => k.startsWith("board:")).sort((a, b) => a[1].at - b[1].at);
function docKey() { return ui.ch === "life" ? "life" : ui.ch === "project" ? (ui.id ? "board:" + ui.id : "") : ui.ch + ":" + ui.id; }
function readHash() {
  const [ch, a, b, c] = location.hash.replace(/^#\/?/, "").split("/").map((s) => { try { return decodeURIComponent(s); } catch { return ""; } });
  const before = docKey() + ui.root + ui.page;
  const addr = (s) => (/^1(\.[1-8])*$/.test(s || "") ? s : "1");
  ui.root = "1";
  if (ch === "week") { ui.ch = ch; ui.id = KEY.test("week:" + a) ? a : isoWeek(today()); ui.page = ["plan", "six"].includes(b) ? b : "review"; ui.root = addr(c); }
  else if (ch === "project") { ui.ch = ch; ui.id = docs.has("board:" + a) ? a : boards()[0]?.[0].slice(6); ui.root = addr(b); }
  else if (ch === "year") { ui.ch = ch; ui.id = /^\d{4}$/.test(a) ? a : today().slice(0, 4); ui.root = addr(b); }
  else if (ch === "life") { ui.ch = ch; ui.id = ""; ui.root = addr(a); }
  else { ui.ch = "day"; ui.id = KEY.test("day:" + a) ? a : today(); }
  if (before !== docKey() + ui.root + ui.page || !ui.sel) ui.sel = ui.ch === "day" ? "4" : ui.ch === "week" && ui.page === "plan" ? "goals" : ui.root;
  ui.open = false;
}
function go(...parts) {
  const hash = "#/" + parts.filter(Boolean).join("/");
  if (location.hash === hash) { readHash(); render(); } else location.hash = hash;
}
function goRoot(root) {
  const r = root === "1" ? "" : root;
  if (ui.ch === "week") go("week", ui.id, "review", r); else if (ui.ch === "life") go("life", r); else go(ui.ch, ui.id, r);
}

/* ---------- 內容 ---------- */
const defaults = () => (ui.ch === "week" ? DOMAINS : ui.ch === "life" ? AGES : ui.ch === "year" ? { "1": ui.id + " 年計劃", ...Object.fromEntries(Object.entries(DOMAINS).slice(1)) } : {});
function node(addr) { const n = get(docKey()).n?.[addr]; return { t: n?.t ?? defaults()[addr] ?? "", b: n?.b ?? "" }; }
const has = (addr) => { const n = get(docKey()).n || {}; return Object.keys(n).some((k) => k.startsWith(addr + ".") && (n[k].t || n[k].b)); };
function lines(text, dots) {
  return text.split("\n").map((l, i) => {
    const m = l.match(/^\s*[-*] \[( |x|X)\] ?(.*)$/);
    if (m) { const on = m[1] !== " "; return `<div class="${on ? "done" : ""}"><input type="checkbox" data-line="${i}" ${on ? "checked" : ""} aria-label="${esc(m[2] || "勾選項")}"><span>${esc(m[2])}</span></div>`; }
    return l.trim() ? `<div class="${dots ? "dot" : ""}"><span>${esc(l)}</span></div>` : "";
  }).join("");
}
function textOf(sel) {
  const d = get(docKey());
  if (ui.ch === "day") return d.c[+sel];
  if (sel === "goals" || sel === "reflect") return d[sel];
  return node(sel).b;
}
function setText(sel, text, tag) {
  change(docKey(), (d) => {
    if (ui.ch === "day") d.c[+sel] = text;
    else if (sel === "goals" || sel === "reflect") d[sel] = text;
    else d.n[sel] = { ...node(sel), b: text };
  }, tag);
}
const isTree = () => ui.ch !== "day" && !(ui.ch === "week" && ui.page !== "review");
const order = () => (ui.ch === "day" ? [..."012345678"] : isTree() ? childAddrs(ui.root) : ["goals", "reflect"]);

/* ---------- 畫面 ---------- */
const cell = (sel, title, body, extra = "", cls = "") =>
  `<div class="cell ${cls} ${ui.sel === sel ? "on" : ""}" data-cell="${sel}"><button class="hit" data-hit="${sel}" aria-label="${title.replace(/<[^>]+>/g, " ").trim() || "空白格"}" ${ui.sel === sel ? 'aria-current="true"' : ""}></button><h2>${title}</h2><div class="body">${body}</div>${extra}</div>`;

function cellHTML(sel) {
  if (ui.ch === "day") {
    const [name, time] = SLOTS[+sel];
    return cell(sel, `<span>${name}</span>${time || ui.id.slice(5)}`, lines(textOf(sel), sel !== "8"), "", sel === "4" ? "mid" : "");
  }
  if (sel === "goals" || sel === "reflect") return cell(sel, sel === "goals" ? "本週目標" : "本週評估・感想・對策", lines(textOf(sel), sel === "goals"), "", sel === "goals" ? "mid" : "");
  const n = node(sel), up = sel === ui.root;
  const corner = up ? (sel === "1" ? "" : `<button class="corner" data-enter="${parentAddr(sel)}">‹ 返回</button>`)
    : `<button class="corner" data-enter="${sel}" aria-label="展開 ${esc(n.t || sel)} 的九宮">${has(sel) ? "▦ " : ""}${sel} ›</button>`;
  return cell(sel, esc(n.t), lines(n.b, false), corner, up ? "mid" : "");
}
function weekPlan() {
  const start = weekStart(ui.id);
  const day = (i) => {
    const date = addDays(start, i), d = get("day:" + date), label = `${date.slice(5).replace("-", "/")} 週${WD[(i + 1) % 7]}`;
    const items = [0, 1, 2, 3, 5, 6, 7, 4].flatMap((s) => d.c[s].split("\n").filter((l) => l.trim()).map((l) => {
      const m = l.match(/^\s*[-*] \[( |x|X)\] ?(.*)$/);
      return `<div class="${m && m[1] !== " " ? "done" : "dot"}"><span>${s === 4 ? "" : `<span class="ghost">${SLOTS[s][1].slice(0, 2)}</span> `}${esc(m ? m[2] : l)}</span></div>`;
    }));
    const frog = d.f ? `<div class="${d.fd ? "done" : ""}"><strong>${d.fd ? "✓ " : ""}青蛙：${esc(d.f)}</strong></div>` : "";
    return `<div class="cell"><button class="hit" data-day="${date}" aria-label="打開 ${label}"></button><h2>${label}${date === today() ? " · 今天" : ""}</h2><div class="body">${frog}${items.join("")}${d.c[8].trim() ? '<div class="ghost">日記已寫</div>' : ""}</div></div>`;
  };
  return `<div class="grid plan">${day(0)}${day(1)}${day(2)}${day(3)}${cellHTML("goals")}${day(4)}${day(5)}${day(6)}${cellHTML("reflect")}</div>`;
}
function sixPage() {
  const d = get(docKey()), week = [...Array(7)].map((_, i) => get("day:" + addDays(weekStart(ui.id), i)));
  const facts = ["先把待辦、訊息和便條看過一遍。", `這一週寫了 ${week.filter((x) => x.c[8].trim()).length} 天日記。`, `本週目標寫了 ${d.goals.split("\n").filter((l) => l.trim()).length} 項。`,
    "對照「年」的八個領域。", `這一週吃掉 ${week.filter((x) => x.f && x.fd).length} 隻青蛙。`, "想想這週一起做事的人。"];
  return `<div class="six">${SIX.map((q, i) => `<section><h2>${STRINGS[i]}　${q}</h2><p>${facts[i]}</p><textarea id="six${i}" data-six="${i}" aria-label="${q}" placeholder="寫下回答">${esc(d.six[i].a)}</textarea>
    <div class="rate"><span>評分</span>${[1, 2, 3, 4, 5].map((s) => `<button class="btn" data-rate="${i}-${s}" aria-pressed="${d.six[i].s === s}" aria-label="${s} 分">${s}</button>`).join("")}</div></section>`).join("")}</div>`;
}
function grid81() {
  const block = (addr) => `<div class="block">${childAddrs(addr).map((a) => {
    const n = node(a), t = n.t || n.b.split("\n")[0].replace(/^\s*[-*] \[.\] ?/, "");
    return `<button data-hit="${a}" class="${a === addr ? "t" : ""} ${ui.sel === a ? "on" : ""}" aria-label="${a} ${esc(t || "空白格")}">${esc(t)}</button>`;
  }).join("")}</div>`;
  return `<div class="scroll81"><div class="g81">${childAddrs(ui.root).map((a) => block(a)).join("")}</div></div>`;
}
const viewSwitch = () => `<div class="seg"><button class="btn" data-all="0" aria-pressed="${!ui.all}">九宮</button><button class="btn" data-all="1" aria-pressed="${ui.all}">81 宮</button></div>`;
const step = (prev, next, what) => `<button class="btn" data-go="${prev}" aria-label="上一${what}">‹</button><button class="btn" data-go="${next}" aria-label="下一${what}">›</button>`;

function leftPage() {
  if (ui.ch === "day") {
    const d = get(docKey()), dt = new Date(ui.id + "T12:00");
    return `<div class="head"><h1>${dt.getMonth() + 1} 月 ${dt.getDate()} 日<small>${dt.getFullYear()} 星期${WD[dt.getDay()]}</small></h1><input type="date" id="date" value="${ui.id}" aria-label="選擇日期">${step("day/" + addDays(ui.id, -1), "day/" + addDays(ui.id, 1), "天")}</div>
      <div class="today ${d.fd ? "done" : ""}"><input type="checkbox" id="frogdone" ${d.fd ? "checked" : ""} aria-label="青蛙吃掉了">${FROG}<input type="text" id="frogtext" value="${esc(d.f)}" maxlength="200" aria-label="今天的青蛙" placeholder="今天先吃掉哪隻青蛙？"></div>
      <div class="grid">${order().map(cellHTML).join("")}</div>`;
  }
  if (ui.ch === "week") {
    const s = weekStart(ui.id), e = addDays(s, 6), md = (x) => +x.slice(5, 7) + "/" + +x.slice(8);
    const suffix = ui.page === "review" ? "" : "/" + ui.page;
    return `<div class="head"><h1>第 ${+ui.id.slice(6)} 週<small>${ui.id.slice(0, 4)}　${md(s)}–${md(e)}</small></h1>${ui.page === "review" ? viewSwitch() : ""}${step("week/" + shiftWeek(ui.id, -1) + suffix, "week/" + shiftWeek(ui.id, 1) + suffix, "週")}<button class="btn" data-go="week/${isoWeek(today())}${suffix}">本週</button></div>
      ${ui.page === "plan" ? weekPlan() : ui.page === "six" ? sixPage() : tree()}`;
  }
  if (ui.ch === "project" && !ui.id) return `<div class="head"><h1>還沒有專案</h1></div><p>一個專案一張九宮：中心寫專案名稱，外圍八格寫章節、步驟或面向。每一格都能再展開成九宮。</p><div><button class="btn main" data-act="newboard">新增第一個專案</button></div>`;
  const title = ui.ch === "life" ? "百年人生計劃" : ui.ch === "year" ? ui.id + " 年計劃" : esc(node("1").t || "未命名專案");
  return `<div class="head"><h1>${title}${ui.root === "1" ? "" : `<small>${ui.root}　${esc(node(ui.root).t)}</small>`}</h1>${ui.root === "1" ? "" : `<button class="btn" data-enter="${parentAddr(ui.root)}">‹ 上一層</button>`}${viewSwitch()}${ui.ch === "year" ? step("year/" + (+ui.id - 1), "year/" + (+ui.id + 1), "年") : ""}</div>${tree()}`;
}
const tree = () => (ui.all ? grid81() : `<div class="grid">${order().map(cellHTML).join("")}</div>`);

function notePage() {
  const sel = ui.sel, o = order(), i = o.indexOf(sel);
  const nav = i < 0 ? "" : `<button class="btn plain" data-step="-1" aria-label="上一格">‹</button><button class="btn plain" data-step="1" aria-label="下一格">›</button>`;
  const close = '<button class="btn main" id="close">完成</button>';
  let where, title = "", more = "";
  if (ui.ch === "day") where = `<span><strong>${SLOTS[+sel][0]} ${SLOTS[+sel][1]}</strong>${ui.id}</span>`;
  else if (!isTree()) where = `<span><strong>${sel === "goals" ? "本週目標" : "本週評估・感想・對策"}</strong>${ui.id}</span>`;
  else {
    where = `<span>位置 ${sel}</span>`;
    title = `<input type="text" id="title" value="${esc(node(sel).t)}" maxlength="200" aria-label="標題" placeholder="標題">`;
    more = sel === ui.root ? "" : `<button class="btn" data-enter="${sel}">展開成九宮</button>`;
  }
  return `<div class="where">${where}${nav}${close}</div>${title}<textarea id="text" aria-label="內容" placeholder="${ui.ch === "day" && sel === "8" ? "今天有什麼值得記住？" : "一行寫一件事"}">${esc(textOf(sel))}</textarea><div class="acts"><button class="btn" data-act="check">＋ 勾選項</button>${more}</div>`;
}
function marks() {
  const m = (hash, label, on) => `<button data-go="${hash}" ${on ? 'aria-current="page"' : ""}>${esc(label)}</button>`;
  const t = today();
  if (ui.ch === "day") return [["昨天", -1], ["今天", 0], ["明天", 1]].map(([l, n]) => m("day/" + addDays(t, n), l, ui.id === addDays(t, n))).join("");
  if (ui.ch === "week") return [["review", "週檢視"], ["plan", "週行程"], ["six", "六弦"]].map(([p, l]) => m(`week/${ui.id}/${p}`, l, ui.page === p)).join("");
  if (ui.ch === "project") return boards().map(([k, d]) => m("project/" + k.slice(6), d.n["1"]?.t || "未命名", k === docKey())).join("") + '<button data-act="newboard" aria-label="新增專案">＋</button>';
  if (ui.ch === "year") { const y = +t.slice(0, 4); return [y - 1, y, y + 1].map((n) => m("year/" + n, String(n), ui.id === String(n))).join(""); }
  return "";
}
function render() {
  const wide = (ui.ch === "week" && ui.page === "six") || (ui.ch === "project" && !ui.id);
  $("#chapters").innerHTML = CHAPTERS.map(([c, l]) => `<button data-ch="${c}" ${ui.ch === c ? 'aria-current="page"' : ""}>${l}</button>`).join("");
  $("#marks").innerHTML = marks(); $("#marks").hidden = narrow.matches && ui.ch === "life";
  $("#spread").className = "spread" + (wide ? " wide" : "");
  $("#left").innerHTML = leftPage();
  $("#note").hidden = wide; $("#note").className = "page note" + (ui.open ? " open" : "");
  $("#note").innerHTML = wide ? "" : notePage();
  status(); markMore();
}
function markMore() {
  const cells = [...document.querySelectorAll(".grid .cell")];
  cells.forEach((c) => c.classList.remove("more"));
  const cut = cells.filter((c) => { const b = c.querySelector(".body"); return b.scrollHeight > b.clientHeight + 2; });
  cut.forEach((c) => c.classList.add("more"));
}
/** 打字時只換那一格，不動正在輸入的欄位。 */
function refreshCell() {
  if (ui.all && isTree()) { const box = $(".scroll81"), x = box.scrollLeft; box.outerHTML = grid81(); $(".scroll81").scrollLeft = x; return; }
  const el = $(`[data-cell="${ui.sel}"]`);
  if (el) { el.outerHTML = cellHTML(ui.sel); markMore(); }
}
function select(sel, focus) {
  ui.sel = sel; typing = "";
  if (narrow.matches && focus && !ui.open) { ui.open = true; history.pushState({ note: 1 }, ""); }
  const scroll = $("#left").scrollTop, x = $(".scroll81")?.scrollLeft; render();
  $("#left").scrollTop = scroll; if (x && $(".scroll81")) $(".scroll81").scrollLeft = x;
  if (focus) { const t = $("#text"); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
function closeNote() { if (history.state?.note) history.back(); else { ui.open = false; render(); } }

/* ---------- 工具 ---------- */
let toastTimer;
function toast(msg, canUndo) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(msg)}</span>${canUndo ? '<button data-act="undo">復原</button>' : "<span></span>"}`;
  el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), canUndo ? 8000 : 3000);
}
function newBoard() {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  change("board:" + id, (d) => { d.at = Date.now(); d.n["1"] = { t: "新專案", b: "" }; });
  go("project", id);
  setTimeout(() => { select("1", true); $("#title")?.focus(); $("#title")?.select(); }, 50);
}
function markdown() {
  if (ui.ch === "day") { const d = get(docKey()); return `# ${ui.id}\n\n${d.f ? `- [${d.fd ? "x" : " "}] 青蛙：${d.f}\n\n` : ""}` + [0, 1, 2, 3, 5, 6, 7, 4, 8].filter((i) => d.c[i].trim()).map((i) => `## ${SLOTS[i].join(" ").trim()}\n\n${d.c[i].trim()}\n`).join("\n"); }
  if (ui.ch === "week" && ui.page !== "review") {
    const d = get(docKey());
    if (ui.page === "plan") return `# ${ui.id} 週行程\n\n## 本週目標\n\n${d.goals}\n\n## 本週評估\n\n${d.reflect}\n`;
    return `# ${ui.id} 六弦\n\n` + SIX.map((q, i) => `## ${q}${d.six[i].s ? `（${d.six[i].s} 分）` : ""}\n\n${d.six[i].a}\n`).join("\n");
  }
  return treeMarkdown(ui.root, node, (a) => has(a));
}
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast("這個瀏覽器不允許複製"); }
}
async function share() {
  const url = location.origin + location.pathname, data = { title: "Dailyfrog 九宮手帳", text: "用九宮格寫一天、一週、一年和一百年。", url };
  if (navigator.share && narrow.matches) { try { await navigator.share(data); } catch { /* 使用者取消 */ } } else copy(url, "網址已複製。只分享工具，不含你寫的內容");
}
function backup() {
  const blob = new Blob([JSON.stringify({ app: "dailyfrog-web", version: 1, savedAt: new Date().toISOString(), docs: Object.fromEntries(docs) }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `Dailyfrog-備份-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast("備份已下載");
}
function dialog(html) { const d = $("#dialog"); d.innerHTML = html; if (!d.open) d.showModal(); }
const closeDialog = () => $("#dialog").open && $("#dialog").close();
async function restore(file) {
  let found;
  try { found = readBackup(await file.text()); } catch { return toast("看不懂這個檔案，請選 Dailyfrog 網頁版的備份"); }
  const keys = Object.keys(found.docs), same = keys.filter((k) => docs.has(k)).length;
  dialog(`<h2>還原這份備份？</h2><p>備份裡有 ${keys.length} 頁${found.savedAt ? `，存於 ${esc(found.savedAt)}` : ""}。</p><p>${same ? `其中 ${same} 頁你現在也有，會換成備份的內容。` : "不會蓋掉現在的任何一頁。"}其他頁保持不變。</p><div class="bar"><button class="btn" data-act="closedialog">取消</button><button class="btn main" id="dorestore">還原</button></div>`);
  $("#dorestore").onclick = () => {
    undos.push(keys.map((k) => [k, docs.get(k)])); typing = "";
    for (const k of keys) put(k, found.docs[k]);
    closeDialog(); readHash(); render(); toast(`已還原 ${keys.length} 頁`, true);
  };
}
function menu() {
  const cream = document.documentElement.dataset.paper === "cream";
  dialog(`<h2>工具</h2><div class="list">
    <button data-act="undo">復原上一步</button><button data-act="copymd">把這一頁複製成文字（Markdown）</button><button data-act="print">列印這一頁</button><button data-act="paper">換成${cream ? "深色" : "米白"}紙</button>
    ${ui.ch === "project" && ui.id ? '<button data-act="delboard">刪除這個專案</button>' : ""}<hr>
    ${demo ? '<button data-act="leavedemo">離開示範，開始寫自己的</button>' : '<button data-act="backup">下載備份<small>把所有內容存成一個檔案</small></button><button data-act="restore">從備份還原<small>換電腦或換瀏覽器時使用</small></button><button data-act="demo">看示範<small>用虛構內容，不影響你寫的</small></button><button data-act="wipe">清除這個瀏覽器裡的全部內容</button>'}
    <hr><button data-act="help">使用說明與隱私</button></div><div class="bar"><button class="btn" data-act="closedialog">關閉</button></div>`);
}
function help() {
  dialog(`<h2>Dailyfrog 怎麼用</h2><p>點任何一格就能寫，內容會自動儲存。</p>
    <ul><li><b>日</b>：先寫今天的青蛙，也就是最該先完成的那件事，再把事情放進時段。晚上在右下角寫日記。</li><li><b>週</b>：用八個領域檢視一週。「週行程」看七天，「六弦」回答六個問題。</li><li><b>專案、年、百年</b>：中心寫主題，外圍寫八個面向。按格子右下角的編號，可以再展開成九宮；「81 宮」一次看兩層。</li></ul>
    <h3>快捷鍵</h3><ul><li>方向鍵移動格子，Enter 開始寫，Esc 回到格子</li><li>⌘Z 或 Ctrl+Z 復原，/ 搜尋</li></ul>
    <h3>你的內容存在哪裡</h3><p>只存在你現在用的這個瀏覽器，不會上傳，網站主人也看不到。因此：</p>
    <ul><li>換手機、電腦或瀏覽器，內容不會跟著過去。</li><li>清除瀏覽資料會一起刪掉；無痕視窗關閉後就沒了。</li><li>Safari 可能清掉七天沒有使用的網站資料。常用的話，請加入主畫面，並定期下載備份。</li><li>和別人共用電腦時，對方打開同一個瀏覽器就看得到。</li></ul>
    <p>網頁版和 Mac 版的 Dailyfrog 各自獨立，內容不會同步。</p><div class="bar"><button class="btn main" data-act="closedialog">知道了</button></div>`);
}
function searchBox() {
  dialog(`<h2>搜尋</h2><input type="search" id="q" aria-label="搜尋內容" placeholder="搜尋所有頁面"><div class="list" id="found"></div><div class="bar"><button class="btn" data-act="closedialog">關閉</button></div>`);
  $("#q").focus();
}
function runSearch(q) {
  q = q.trim().toLowerCase();
  const out = [];
  if (q) for (const [key, d] of docs) {
    const [type, id = ""] = key.split(":");
    const hit = (text, hash, label) => { const i = text.toLowerCase().indexOf(q); if (i >= 0) out.push([hash, label, text.slice(Math.max(0, i - 15), i + 50).replace(/\n/g, " ")]); };
    if (type === "day") { hit(d.f, "day/" + id, id + " 青蛙"); d.c.forEach((t, i) => hit(t, "day/" + id, `${id} ${SLOTS[i][0]}`)); continue; }
    if (type === "week") { hit(d.goals, `week/${id}/plan`, id + " 本週目標"); hit(d.reflect, `week/${id}/plan`, id + " 本週評估"); d.six.forEach((s) => hit(s.a, `week/${id}/six`, id + " 六弦")); }
    const base = { week: `week/${id}/review`, board: "project/" + id, year: "year/" + id, life: "life" }[type];
    const name = { week: id, board: d.n?.["1"]?.t || "專案", year: id + " 年", life: "百年" }[type];
    for (const [a, n] of Object.entries(d.n)) hit(n.t + "\n" + n.b, base + (a === "1" ? "" : "/" + parentAddr(a)), `${name} ${a}`);
  }
  $("#found").innerHTML = out.slice(0, 50).map(([h, l, t]) => `<button data-go="${h}">${esc(t)}<small>${esc(l)}</small></button>`).join("") || (q ? "<p>找不到。</p>" : "");
}

const acts = {
  newboard: newBoard, undo, copymd: () => copy(markdown(), "這一頁已複製"), print: () => window.print(), backup, help, search: searchBox, share, menu, closedialog() {},
  check() { const t = $("#text"), v = t.value, add = (v && !v.endsWith("\n") ? "\n" : "") + "- [ ] "; t.value = v + add; setText(ui.sel, t.value); refreshCell(); t.focus(); t.setSelectionRange(t.value.length, t.value.length); },
  paper() { const p = document.documentElement.dataset.paper === "cream" ? "dark" : "cream"; setPaper(p); try { localStorage.setItem(PREFIX + "paper", p); } catch { /* 只是偏好 */ } },
  delboard() { const key = docKey(); undos.push([[key, docs.get(key)]]); typing = ""; put(key, null); go("project"); readHash(); render(); toast("專案已刪除", true); },
  restore: () => $("#file").click(),
  demo: () => (location.href = location.pathname + "?demo=1"), leavedemo: () => (location.href = location.pathname),
  wipe() { dialog(`<h2>清除全部內容？</h2><p>這個瀏覽器裡的 ${docs.size} 頁會全部刪除。關閉網頁後就無法復原，建議先下載備份。</p><div class="bar"><button class="btn" data-act="backup">先下載備份</button><button class="btn" data-act="closedialog">取消</button><button class="btn main" data-act="dowipe">全部刪除</button></div>`); },
  dowipe() { undos.push([...docs]); typing = ""; for (const k of [...docs.keys()]) put(k, null); go("day"); toast("已清除", true); },
  gotit() { $("#notice").hidden = true; try { localStorage.setItem(PREFIX + "seen", "1"); } catch { /* 下次再提醒 */ } },
};
function setPaper(p) { document.documentElement.dataset.paper = p; $('meta[name="theme-color"]').content = p === "cream" ? "#f4f0e6" : "#1a2126"; }

/* ---------- 事件 ---------- */
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (b.id === "close") return closeNote();
  if (d.act) { if (b.closest("#dialog") && d.act !== "backup") closeDialog(); if (b.closest("#toast")) $("#toast").hidden = true; return acts[d.act](); }
  if (d.go) { closeDialog(); return go(...d.go.split("/")); }
  if (d.ch) return go(d.ch);
  if (d.day) return go("day", d.day);
  if (d.enter) return goRoot(d.enter);
  if (d.hit) return select(d.hit, true);
  if (d.all) { ui.all = d.all === "1"; if (!order().includes(ui.sel)) ui.sel = ui.root; return render(); }
  if (d.step) { const o = order(); return select(o[(o.indexOf(ui.sel) + +d.step + o.length) % o.length], true); }
  if (d.rate) { const [i, s] = d.rate.split("-").map(Number); change(docKey(), (x) => (x.six[i].s = x.six[i].s === s ? 0 : s)); document.querySelectorAll(`[data-rate^="${i}-"]`).forEach((r) => r.setAttribute("aria-pressed", get(docKey()).six[i].s === +r.dataset.rate.slice(2))); }
});
document.addEventListener("input", (e) => {
  const t = e.target, tag = docKey() + ui.sel + t.id;
  if (t.id === "text") { setText(ui.sel, t.value, tag); refreshCell(); }
  else if (t.id === "title") { const b = node(ui.sel).b; change(docKey(), (d) => (d.n[ui.sel] = { t: t.value, b }), tag); refreshCell(); if (ui.sel === "1" && ui.ch === "project") { $("#marks").innerHTML = marks(); $(".head h1").textContent = t.value || "未命名專案"; } }
  else if (t.id === "frogtext") change(docKey(), (d) => (d.f = t.value), tag);
  else if (t.dataset.six) change(docKey(), (d) => (d.six[+t.dataset.six].a = t.value), tag);
  else if (t.id === "q") runSearch(t.value);
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "date" && t.value) go("day", t.value);
  else if (t.id === "frogdone") { change(docKey(), (d) => (d.fd = t.checked)); t.closest(".today").classList.toggle("done", t.checked); }
  else if (t.id === "file" && t.files[0]) { restore(t.files[0]); t.value = ""; }
  else if (t.dataset.line) {
    const sel = t.closest("[data-cell]").dataset.cell;
    setText(sel, toggleLine(textOf(sel), +t.dataset.line)); const line = t.dataset.line;
    t.closest("[data-cell]").outerHTML = cellHTML(sel); markMore(); if (sel === ui.sel) $("#text").value = textOf(sel);
    $(`[data-cell="${sel}"] [data-line="${line}"]`)?.focus();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229 || $("#dialog").open) return;
  const field = e.target.matches("textarea, input:not([type=checkbox])");
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !field) { e.preventDefault(); return undo(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape" && field) { if (ui.open) return closeNote(); e.target.blur(); return $(`[data-hit="${ui.sel}"]`)?.focus(); }
  if (e.key === "Enter" && e.target.id === "title") { e.preventDefault(); return $("#text").focus(); }
  if (field) return;
  if (e.key === "/") { e.preventDefault(); return searchBox(); }
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key], hit = e.target.closest?.(".cell .hit");
  if (move && hit) {
    e.preventDefault();
    const all = [...document.querySelectorAll(".grid .hit")], i = all.indexOf(hit), n = i + move;
    if (n < 0 || n > 8 || (Math.abs(move) === 1 && Math.floor(n / 3) !== Math.floor(i / 3))) return;
    if (all[n].dataset.hit) select(all[n].dataset.hit, false);
    document.querySelectorAll(".grid .hit")[n].focus();
  }
});
document.addEventListener("focusout", () => (typing = ""));
$("#dialog").addEventListener("click", (e) => e.target === e.currentTarget && closeDialog());
addEventListener("popstate", () => { readHash(); render(); });
narrow.addEventListener("change", render);
addEventListener("resize", markMore);
// 另一個分頁改了內容：更新這裡，不覆蓋正在打字的欄位。
addEventListener("storage", (e) => {
  if (demo || (e.key && !e.key.startsWith(PREFIX))) return;
  if (!e.key) load();
  else { const key = e.key.slice(PREFIX.length); if (!KEY.test(key)) return; if (e.newValue) try { docs.set(key, cleanDoc(key, JSON.parse(e.newValue))); } catch { return; } else docs.delete(key); }
  const f = document.activeElement, id = f?.matches("textarea, input[type=text]") ? f.id : "", at = id && f.selectionStart;
  render();
  if (id && $("#" + id)) { const x = $("#" + id); x.focus(); x.setSelectionRange(at, at); }
});
// 過了午夜再回來，停在「今天」的人換到新的一天。
document.addEventListener("visibilitychange", () => {
  if (document.hidden || today() === shownToday) return;
  const was = shownToday; shownToday = today();
  if (ui.ch === "day" && ui.id === was && !ui.open && !document.activeElement?.matches("textarea, input")) go("day", shownToday); else $("#marks").innerHTML = marks();
});
const fit = () => document.documentElement.style.setProperty("--vh", visualViewport.height + "px");
if (window.visualViewport) { visualViewport.addEventListener("resize", fit); fit(); }

/* ---------- 開始 ---------- */
let paper = "dark", seen = false, usable = true;
try { paper = localStorage.getItem(PREFIX + "paper") || "dark"; seen = !!localStorage.getItem(PREFIX + "seen"); if (!demo) load(); } catch { usable = false; failed = true; }
setPaper(paper);
if (demo) {
  const { demoDocs } = await import("./demo.js");
  for (const [k, d] of Object.entries(demoDocs(today()))) docs.set(k, cleanDoc(k, d));
  $("#notice p").textContent = "這是示範，內容都是虛構的。你可以隨意修改，離開後不會保存。";
  $("#notice div").innerHTML = '<button class="btn" data-act="leavedemo">開始寫自己的</button>';
  $("#notice").hidden = false;
} else if (!seen) $("#notice").hidden = false;
if (usable && !demo) navigator.storage?.persist?.().catch(() => {});
history.replaceState(null, "");
readHash(); render();
