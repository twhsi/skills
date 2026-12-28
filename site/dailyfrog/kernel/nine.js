// 樹狀九宮：中心一格、外圍八格，每格都能再展開。週檢視、專案、年、百年共用。
import { childAddrs, parentAddr, treeMarkdown } from "../core.js";
import { app } from "./host.js";
import { $, esc, icon, MARK } from "./dom.js";
import { ui, chapter, doc, cell, render } from "./view.js";
import { t } from "./i18n.js";

const DEEPEST = 11; // core.js 只收 12 層，最底層不再往下展開
/** 網址裡的層：1.3.5。不認得的回到最上層。 */
export const addr = (s) => (/^1(\.[1-8])*$/.test(s || "") ? s.split(".").slice(0, DEEPEST + 1).join(".") : "1");
export function node(a) { const n = doc().n?.[a], x = { t: n?.t ?? chapter().defaults?.(ui.id)[a] ?? "", b: n?.b ?? "" }; if (n?.c) x.c = n.c; return x; }
export const has = (a) => { const n = doc().n || {}; return Object.keys(n).some((k) => k.startsWith(a + ".") && (n[k].t || n[k].b)); };
const kids = (a) => childAddrs(a).filter((x) => x !== a && (has(x) || doc().n[x]?.t || doc().n[x]?.b)).length;
export const canOpen = (a) => a.split(".").length - 1 <= DEEPEST;
const brief = (a) => { const n = node(a); return n.t || n.b.split("\n")[0].replace(MARK, ""); };
/** 八個人生領域的顏色編號，由章節的 areas(位置) 決定。展開後由中心格帶著原本的領域。 */
const area = (a) => (chapter().areas && a.includes(".") ? chapter().areas(a.split(".")[1]) : "");
const areaOf = (sel) => (ui.root === "1" ? (sel.split(".").length === 2 ? area(sel) : "") : sel === ui.root ? area(sel) : "");
const tagK = (k) => (k ? ` data-k="${k}"` : "");
/** 使用者自己選的顏色蓋過領域色。 */
const paint = (a, k) => { const c = doc().n?.[a]?.c; return c ? ` data-k="${c}" data-c` : tagK(k); };

const viewSwitch = () => `<div class="seg"><button data-all="0" aria-pressed="${!ui.all}">${t("九宮")}</button><button data-all="1" aria-pressed="${ui.all}">${t("81 宮")}</button></div>`;
/** 展開後的路徑，每一層都能點回去。 */
function crumbs(top) {
  if (ui.root === "1") return "";
  const path = ui.root.split(".").slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join("."));
  return `<nav class="crumbs" aria-label="${t("上層")}">${path.map((a) => `<button data-enter="${a}">${a === "1" ? top : esc(node(a).t || t("未命名"))}</button>${icon("next")}`).join("")}</nav>`;
}
export const headLine = (top, o = {}) => `<div class="head">${crumbs(top)}<h1 class="${ui.root === "1" && !o.long ? "" : "long"}">${ui.root === "1" ? top + (o.small ?? "") : esc(node(ui.root).t || t("未命名"))}</h1>${o.plain ? "" : viewSwitch()}${o.step ?? ""}</div>`;
function grid81() {
  const block = (a) => `<div class="block ${a === ui.root ? "mid" : ""}">${childAddrs(a).map((x) => `<button data-hit="${x}"${paint(x, areaOf(x))} class="${x === a ? "t" : ""} ${ui.sel === x ? "on" : ""}" aria-label="${esc(brief(x) || t("空白格"))}">${esc(brief(x))}</button>`).join("")}</div>`;
  return `<div class="scroll81"><div class="g81">${childAddrs(ui.root).map(block).join("")}</div></div>`;
}
export const board = () => (ui.all ? grid81() : `<div class="grid tree">${childAddrs(ui.root).map((a) => chapter().cell(a)).join("")}</div>`);

/** 章節裡和九宮有關的部分；章節插件用 { ...nine, 自己的 } 接上去。 */
export const nine = {
  tree: () => true,
  order: () => childAddrs(ui.root),
  start: () => ui.root,
  text: (sel) => node(sel).b,
  put(d, sel, text) { d.n[sel] = { ...node(sel), b: text }; },
  title(d, sel, x) { d.n[sel] = { ...node(sel), t: x }; },
  titled(x) { if (ui.sel === ui.root && ui.root !== "1") $(".head h1").textContent = x || t("未命名"); },
  written() { return !this.first || Object.entries(doc().n).some(([a, n]) => n.b || (n.t && a !== "1")); },
  hint(sel) { return sel !== "1" || this.written() ? "" : this.first; },
  cell(sel) {
    const n = node(sel), up = sel === ui.root, count = up ? 0 : kids(sel);
    // 有滑鼠時，「展開」移到格子上才出現；裡面寫過的格子一直留著小九宮
    const foot = up ? (sel === "1" ? "" : `<button class="corner back" data-enter="${parentAddr(sel)}" aria-label="${t("返回上一層")}">${icon("prev")}${t("返回")}</button>`)
      : canOpen(sel) ? `<button class="corner ${count ? "full" : ""}" data-enter="${sel}" aria-label="${t("展開「{0}」的九宮", esc(n.t || t("空白格")))}${count ? t("，已寫 {0} 格", count) : ""}"><span class="go">${count ? t("展開 {0} 格", count) : t("展開")}${icon("next")}</span>${count ? icon("nine") : ""}</button>` : "";
    return cell(sel, esc(n.t), n.b, { foot, cls: up ? "mid" : "", attrs: paint(sel, areaOf(sel)) });
  },
  note(sel) {
    return {
      attrs: paint(sel, area(sel)),
      where: `<p>${sel === ui.root ? t("中心主題") : t("屬於「{0}」", esc(node(parentAddr(sel)).t || t("未命名")))}</p>`,
      title: `<input type="text" id="title" value="${esc(node(sel).t)}" maxlength="200" aria-label="${t("標題")}" placeholder="${t("標題")}">`,
      more: sel === ui.root || !canOpen(sel) ? "" : `<button class="btn" data-enter="${sel}">${t("展開成九宮")}</button>`,
    };
  },
  /** 81 宮打字時只換那幾個小格。 */
  refresh() {
    if (!ui.all) return false;
    document.querySelectorAll(`.g81 [data-hit="${ui.sel}"]`).forEach((b) => { b.textContent = brief(ui.sel); b.setAttribute("aria-label", brief(ui.sel) || t("空白格")); });
    return true;
  },
  markdown: () => treeMarkdown(ui.root, node, has),
};
/** 搜尋一棵樹。 */
export function findTree(n, base, name, defs, hit) {
  for (const [a, x] of Object.entries(n)) {
    const path = a.split(".").map((_, i, all) => all.slice(0, i + 1).join(".")).slice(1).map((k) => n[k]?.t ?? defs[k] ?? "").map((x) => x || t("未命名"));
    hit(x.t + "\n" + x.b, base + (parentAddr(a) === "1" ? "" : "/" + parentAddr(a)), [name, ...path].join("・"), { sel: a });
  }
}
export function listenNine() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-all]"); if (!b) return;
    ui.all = b.dataset.all === "1"; if (!chapter().order().includes(ui.sel)) ui.sel = ui.root;
    render(); app.emit("switched");
  });
}
