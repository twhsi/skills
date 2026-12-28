// 畫面層：現在在哪一頁、選到哪一格、怎麼重畫。每一章長什麼樣子由章節插件決定。
//
// 章節插件（見 docs/插件開發.md）：
//   id、name、icon        標籤
//   route(parts)          從網址讀出 ui.id／ui.page／ui.root
//   key()                 這一頁存在哪個鍵
//   order()、start()      九格的順序、第一次進來選哪一格
//   left()、cell(sel)     左頁、單一格
//   note(sel)             右頁上緣：{ where, title?, more?, placeholder? }
//   text(sel)、put(doc, sel, text)
//   keyOf(sel)            這一格存在別的鍵時才需要（本週日記）
//   pages()               這一章的小標籤：[{ go, label, on } 或 { act, label, short }]
//   其他都可以省略：hint、tree、wide、at、fix、titled、markdown、find、rows
import { toggleLine } from "../core.js";
import { app } from "./host.js";
import { store } from "./store.js";
import { $, esc, icon, root, narrow } from "./dom.js";
import { t } from "./i18n.js";
import { mirror } from "./editor.js";

export const ui = { ch: "", id: "", page: "", root: "1", sel: "", all: false, open: false };
export const chapter = () => app.chapters.get(ui.ch);
export const docKey = () => chapter().key();
export const doc = () => store.get(docKey());
export const textOf = (sel) => chapter().text(sel);
export const isTree = () => !!chapter().tree?.();
/** 一頁有好幾天時（本週日記），每一格存在自己那一天。 */
const setText = (sel, text, tag) => store.change(chapter().keyOf?.(sel) ?? docKey(), (d) => chapter().put(d, sel, text), tag);
/** 換頁後要落在哪一格，只用一次。 */
let want = null, landing = null;
export const landOn = (to) => (want = to);

/* ---------- 網址 # 後面就是位置，上一頁可以返回 ---------- */
export function readHash() {
  const [ch, ...parts] = location.hash.replace(/^#\/?/, "").split("/").map((s) => { try { return decodeURIComponent(s); } catch { return ""; } });
  const was = { ...ui }, before = was.ch ? docKey() + ui.root + ui.page : "", c = app.chapters.get(ch) ?? app.chapters.values().next().value;
  ui.ch = c.id; ui.root = "1"; ui.id = ""; c.route(parts);
  if (want?.sel) ui.sel = want.sel;
  else if (!was.sel || before !== docKey() + ui.root + ui.page) {
    // 換日、換週、換年時留在同一格
    const same = was.sel && was.ch === ui.ch && c.keepSel !== false && was.page === ui.page && was.root === ui.root && c.order().includes(was.sel);
    if (!same) ui.sel = c.start();
  }
  landing = want; want = null;
  ui.open = false;
}
export function arrive() {
  const was = { ...ui, key: docKey() };
  app.emit("leaving", was);
  readHash(); render();
  if (landing) land(landing); else if (was.open) hitOf(ui.sel)?.focus({ preventScroll: true });
  landing = null;
  app.emit("arrived", was);
}
export const hitOf = (sel) => $(`[data-hit="${sel}"]`);
/** 換頁後把焦點帶到指定的地方。 */
function land(to) {
  if (to.edit) { select(ui.sel, true); $("#title")?.focus(); return $("#title")?.select(); }
  const field = to.at && $("#" + to.at), box = to.at ? field?.closest("section, .today") : hitOf(ui.sel)?.closest(".cell, .block button");
  if (field && !narrow.matches) field.focus({ preventScroll: true });
  else if (!to.at) hitOf(ui.sel)?.focus({ preventScroll: true });
  if (!box || !to.found) return;
  box.scrollIntoView({ block: "nearest", inline: "nearest" });
  box.classList.add("found"); setTimeout(() => box.classList.remove("found"), 2000);
}
export function go(...parts) {
  const hash = "#/" + parts.filter(Boolean).join("/");
  if (location.hash === hash) arrive(); else location.hash = hash;
}
/** 展開或回到某一層。往上走時選取剛才那一格。 */
export function goRoot(to) {
  want = { sel: ui.root.startsWith(to + ".") ? ui.root.split(".").slice(0, to.split(".").length + 1).join(".") : to };
  go(...chapter().at(to === "1" ? "" : to));
}

/* ---------- 重畫 ---------- */
let printing = false, navAt = "", drawn = "", drawnSel = "";
/** 格子裡最多畫 80 行，再多也看不到；逐日清單和列印時全部畫出來。 */
export function lines(text, dots) {
  const all = text.split("\n");
  return (printing || chapter().rows?.() ? all : all.slice(0, 80)).map((l, i) => {
    const m = l.match(/^\s*[-*] \[( |x|X)\] ?(.*)$/);
    if (m) { const on = m[1] !== " "; return `<div class="item ${on ? "done" : ""}"><label class="tick"><input type="checkbox" data-line="${i}" ${on ? "checked" : ""} aria-label="${esc(m[2] || t("勾選項"))}"></label><span>${esc(m[2])}</span></div>`; }
    return l.trim() ? `<div class="${dots ? "dot" : ""}"><span>${esc(l)}</span></div>` : "";
  }).join("");
}
/** 一格的外殼。o：{ dots, foot, cls, attrs, now, tag } */
export function cell(sel, title, text, o = {}) {
  const label = title.replace(/<[^>]+>/g, " ").trim() || t("空白格"), tip = text.trim() ? "" : chapter().hint?.(sel) ?? "", on = ui.sel === sel;
  return `<div class="cell ${o.cls ?? ""} ${o.now ? "now" : ""} ${on ? "on" : ""}" data-cell="${sel}"${o.attrs ?? ""}><button class="hit" data-hit="${sel}" data-name="${label}" aria-label="${o.now ? t("現在，") : ""}${label}" ${on ? 'aria-current="true"' : ""}></button><h2>${title}</h2>${o.tag ? `<span class="tag">${o.tag}</span>` : ""}<div class="body">${lines(text, o.dots)}${tip ? `<p class="hint">${tip}</p>` : ""}</div><div class="foot"><span class="rest">${t("還有…")}</span>${o.foot ?? ""}</div></div>`;
}
/** 換日、換週、換年共用：回到現在、上一個、下一個。 */
export const step = (prev, next, what, back = "", backTo = "") => `<div class="step">${back ? `<button class="btn" data-go="${backTo}">${back}</button>` : ""}<button class="btn plain sq" data-nav="prev" data-go="${prev}" aria-label="${t("上一" + what)}" title="${t("上一" + what)}">${icon("prev")}</button><button class="btn plain sq" data-nav="next" data-go="${next}" aria-label="${t("下一" + what)}" title="${t("下一" + what)}">${icon("next")}</button></div>`;

function notePage() {
  const sel = ui.sel, i = chapter().order().indexOf(sel), n = chapter().note(sel);
  const nav = i < 0 ? "" : `<button class="btn plain sq" data-step="-1" data-nav="up" aria-label="${t("上一格")}" title="${t("上一格")}">${icon("up")}</button><button class="btn plain sq" data-step="1" data-nav="down" aria-label="${t("下一格")}" title="${t("下一格")}">${icon("down")}</button>`;
  return `<div class="notehead"${n.attrs ?? ""}><div class="where">${n.where}${nav}<button class="btn main close" id="close">${t("完成")}</button></div>${n.title ?? ""}</div><div class="sheet"><textarea id="text" aria-label="${t("內容")}" placeholder="${n.placeholder ?? t("一行寫一件事")}">${esc("\n" + textOf(sel))}</textarea><div id="mirror" class="mirror" aria-hidden="true"></div></div><div class="acts"><button class="btn" data-act="check"><span class="box"></span>${t("勾選項")}</button>${n.more ?? ""}</div>`;
}
/** 左緣是章節的索引標籤，右緣是這一章裡的小標籤（窄畫面分別在下緣和上緣）。 */
export function drawNav() {
  const nav = $("#chapters"), row = $("#marks"), x = [nav.scrollLeft, nav.scrollTop, row.scrollLeft, row.scrollTop], pages = chapter().pages?.() ?? [], at = docKey() + ui.page;
  nav.innerHTML = [...app.chapters.values()].map((c) => `<button data-ch="${c.id}" ${ui.ch === c.id ? 'aria-current="page"' : ""}>${icon(c.icon ?? c.id)}<span>${t(c.name)}</span></button>`).join("");
  row.innerHTML = pages.map((p) => p.act ? `<button class="add" data-act="${p.act}" aria-label="${esc(p.label)}" title="${esc(p.label)}"><span>${p.short}</span></button>` : `<button data-go="${p.go}" title="${esc(p.label)}" ${p.on ? 'aria-current="page"' : ""}><span>${esc(p.label)}</span></button>`).join("");
  row.hidden = !pages.length;
  [nav.scrollLeft, nav.scrollTop, row.scrollLeft, row.scrollTop] = x;
  if (at !== navAt) row.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  navAt = at;
}
export function render() {
  const c = chapter(), wide = c.wide?.() ?? false; // false、"one" 只有左頁、"both" 一頁跨兩邊
  const key = docKey() + ui.root + ui.page + ui.all, same = key === drawn, left = $("#left"), y = left.scrollTop, fy = $(".fill")?.scrollTop, old = $(".scroll81"), x = old?.scrollLeft, oy = old?.scrollTop;
  const sheetY = same && drawnSel === ui.sel ? $(".sheet")?.scrollTop : 0, back = focusKey();
  root.dataset.ch = ui.ch;
  drawNav();
  left.className = "page left" + (wide === "both" ? " two" : "");
  left.innerHTML = c.left();
  $("#note").hidden = !!wide; $("#note").className = "page note" + (ui.open ? " open" : "");
  $("#note").innerHTML = wide ? "" : notePage();
  fitHead(); markMore(); mirror();
  // 同一頁重畫時停在原處；81 宮第一次打開時對準中心
  const now81 = $(".scroll81");
  left.scrollTop = same ? y : 0; if (same && fy) $(".fill").scrollTop = fy;
  if (now81) { now81.scrollLeft = same && old ? x : (now81.scrollWidth - now81.clientWidth) / 2; now81.scrollTop = same && old ? oy : (now81.scrollHeight - now81.clientHeight) / 2; }
  if (sheetY) $(".sheet").scrollTop = sheetY;
  drawn = key; drawnSel = ui.sel;
  if (back) $(back)?.focus({ preventScroll: true });
}
/** 路徑太長時，露出最後一層。 */
export function fitHead() { const c = $(".crumbs"); if (c) c.scrollLeft = c.scrollWidth; }
/** 按鈕重畫後把焦點還給同一顆，鍵盤才能連續按。 */
function focusKey() {
  const f = document.activeElement; if (!f?.closest(".book") || f.matches("textarea, input[type=text]")) return "";
  if (f.id) return "#" + f.id;
  for (const a of ["nav", "ch", "all", "go", "hit"]) if (f.dataset[a]) return `[data-${a}="${CSS.escape(f.dataset[a])}"]`;
  return "";
}
export function markMore() {
  const cells = [...document.querySelectorAll(".grid .cell")];
  cells.forEach((c) => c.classList.remove("more"));
  const cut = cells.filter((c) => { const b = c.querySelector(".body"); return b.scrollHeight > b.clientHeight + 2; });
  cut.forEach((c) => c.classList.add("more"));
}
/** 打字時只換那一格，不動正在輸入的欄位。 */
export function refreshCell() {
  app.emit("counted");
  if (chapter().refresh?.()) return;
  const el = $(`[data-cell="${ui.sel}"]`);
  if (el) el.outerHTML = chapter().cell(ui.sel);
  dropHints();
  if (el) markMore();
}
/** 寫了第一個字，其他格的引導就收起來。 */
export function dropHints() { if (chapter().written?.()) document.querySelectorAll(".grid .hint").forEach((h) => h.remove()); }

export function select(sel, focus) {
  const from = ui.sel, moved = from !== sel; ui.sel = sel; store.typing = "";
  const opened = narrow.matches && focus && !ui.open;
  if (opened) { app.emit("leaving", { ...ui, key: docKey() }); ui.open = true; history.pushState({ note: 1 }, ""); }
  render();
  if (moved) $(`[data-cell="${sel}"]`)?.classList.add("picked");
  if (focus) { const t = $("#text"); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); $(".sheet").scrollTop = $(".sheet").scrollHeight; }
  if (opened) app.emit("opened"); else if (moved) app.emit("picked", { from, to: sel });
}
export function closeNote() { if (history.state?.note) history.back(); else { ui.open = false; render(); } }

/* ---------- 事件 ---------- */
export function listen() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (b.id === "close") return closeNote();
    if (d.act) { if (b.closest("#dialog") && !("stay" in d)) closeDialog(); if (b.closest("#toast")) $("#toast").hidden = true; return app.acts[d.act]?.(b); }
    if (d.to) want = JSON.parse(d.to);
    if (d.go) { closeDialog(); return go(...d.go.split("/")); }
    if (d.ch) return go(d.ch);
    if (d.enter) return goRoot(d.enter);
    if (d.hit) return select(d.hit, true);
    if (d.step) { const o = chapter().order(); return select(o[(o.indexOf(ui.sel) + +d.step + o.length) % o.length], true); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target, tag = docKey() + ui.sel + t.id;
    if (t.id === "text") { mirror(e); if (t.value !== textOf(ui.sel)) setText(ui.sel, t.value, tag); refreshCell(); }
    else if (t.id === "title") { store.change(docKey(), (d) => chapter().title(d, ui.sel, t.value), tag); refreshCell(); chapter().titled?.(t.value); }
  });
  document.addEventListener("change", (e) => {
    const line = e.target.dataset.line; if (!line) return;
    const sel = e.target.closest("[data-cell]").dataset.cell;
    setText(sel, toggleLine(textOf(sel), +line));
    e.target.closest("[data-cell]").outerHTML = chapter().cell(sel); markMore(); app.emit("counted");
    const now = $(`[data-cell="${sel}"] [data-line="${line}"]`);
    now?.closest(".item").classList.add("ticked");
    if (sel === ui.sel) { $("#text").value = textOf(sel); mirror(); }
    now?.focus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229 || $("#dialog").open) return;
    const field = e.target.matches("textarea, input:not([type=checkbox])");
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !field) { e.preventDefault(); return undo(); }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape" && field) { if (ui.open) return closeNote(); e.target.blur(); return hitOf(ui.sel)?.focus(); }
    if (e.key === "Enter" && e.target.id === "title") { e.preventDefault(); return $("#text").focus(); }
    if (field) return;
    if (app.keys?.[e.key]) { e.preventDefault(); return app.keys[e.key](); }
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key], hit = e.target.closest?.(".cell .hit");
    if (move && hit) {
      e.preventDefault();
      const hits = () => [...$("#left").querySelectorAll(".grid .hit")], all = hits(), i = all.indexOf(hit), rows = chapter().rows?.(), n = i + (rows ? Math.sign(move) : move);
      if (!all[n]) return;
      if (rows ? n < 0 || n > 8 || Math.abs(move) === 1 : n < 0 || n > 8 || (Math.abs(move) === 1 && Math.floor(n / 3) !== Math.floor(i / 3))) return;
      if (all[n].dataset.hit) select(all[n].dataset.hit, false);
      hits()[n].focus();
    }
  });
  document.addEventListener("focusout", () => (store.typing = ""));
  $("#dialog").addEventListener("click", (e) => e.target === e.currentTarget && closeDialog());
  addEventListener("popstate", arrive);
  narrow.addEventListener("change", render);
  const refit = () => { if ("ready" in root.dataset) { fitHead(); markMore(); } };
  addEventListener("resize", refit); app.on("refit", refit);
  for (const [name, on] of [["beforeprint", true], ["afterprint", false]]) addEventListener(name, () => {
    printing = on; app.emit("print", on);
    $("#left").querySelectorAll("[data-cell]").forEach((c) => (c.outerHTML = chapter().cell(c.dataset.cell))); markMore();
  });
  app.on("saved", status);
  // 別處（另一個分頁、或同步的後端）改了內容：更新這裡，不覆蓋正在打字的欄位。
  app.on("synced", () => {
    const f = document.activeElement, id = f?.matches("textarea, input[type=text]") ? f.id : "", at = id && f.selectionStart;
    render();
    if (id && $("#" + id)) { const x = $("#" + id); x.focus(); x.setSelectionRange(at, at); }
  });
  const fit = () => root.style.setProperty("--vh", visualViewport.height + "px");
  if (window.visualViewport) { visualViewport.addEventListener("resize", fit); fit(); }
}

/* ---------- 狀態、提示、對話框 ---------- */
export function status() {
  const el = $("#status"), [long, short] = store.failed ? [t("存不進去，請先下載備份"), t("存不進去，請備份")] : store.backend.label;
  el.className = "status" + (store.failed ? " bad" : "");
  if (el.dataset.now !== long) { el.dataset.now = long; el.innerHTML = `<span class="wide-only">${long}</span><span class="narrow-only">${short}</span>`; }
}
let toastTimer;
export function toast(msg, canUndo) {
  const el = $("#toast");

  el.innerHTML = `<span>${esc(msg)}</span>${canUndo ? `<button data-act="undo">${t("復原")}</button>` : "<span></span>"}`;
  el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), canUndo ? 8000 : 3000);
}
export function dialog(html) { const d = $("#dialog"); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
export const closeDialog = () => $("#dialog").open && $("#dialog").close();
export function undo() {
  if (!store.undo()) return toast(t("沒有可以復原的動作"));
  chapter().fix?.();
  render(); hitOf(ui.sel)?.focus(); toast(t("已復原"));
}
