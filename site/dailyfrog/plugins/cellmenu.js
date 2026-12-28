// 九宮格的右鍵選單（手機長按）：複製整格、貼上、顏色、交換位置、移到下一層、複製文字、清空。
// 只用在樹狀九宮（週檢視、專案、年、百年）。所有動作都是一次復原。
import { childAddrs, parentAddr, treeMarkdown, takeTree, dropTree, putTree, fitsAt, blankNode } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc } from "../kernel/dom.js";
import { ui, chapter, docKey, doc, render, select, goRoot, toast, hitOf } from "../kernel/view.js";
import { node, has, canOpen } from "../kernel/nine.js";
import { t } from "../kernel/i18n.js";

/** 八種顏色，用的是 app.css 的 --k1…--k8，三種紙色和列印都已調好。照色環排。 */
const COLORS = [["2", t("紅")], ["1", t("橙")], ["7", t("黃")], ["6", t("綠")], ["4", t("青")], ["3", t("藍")], ["5", t("紫")], ["8", t("桃紅")]];
/** 九格的位置，給「交換位置」「移到下一層」的清單用。 */
const SPOT = ["↖", "↑", "↗", "←", "·", "→", "↙", "↓", "↘"];
const isAddr = (s) => /^1(\.[1-8])*$/.test(s || "");
const label = (a) => { const n = node(a); return n.t || n.b.split("\n").find((l) => l.trim())?.replace(/^\s*[-*] \[( |x|X)\] ?/, "") || ""; };
const name = (a) => label(a) || t("空白格");
const spot = (a) => SPOT[childAddrs(parentAddr(a)).indexOf(a)] ?? "";
const empty = (a) => blankNode(node(a)) && !has(a);
const count = (tree) => Object.keys(tree).length;
/** 這一格連同下層。複製到別處時，標題用畫面上看到的（含預設的領域名稱）；
 *  在同一頁交換、搬動時不帶預設名稱，年、週的領域和百年的年齡段留在原位。 */
function grab(a, shown = false) { const tree = takeTree(doc().n, a), root = node(a); if (shown && !blankNode(root)) tree["1"] = root; return tree; }

let clip = null; // { tree, from }
let menu = null, at = "", back = null;

async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* iframe 可能不允許，改用舊方法 */ }
  const t = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  t.style.cssText = "position:fixed;opacity:0;left:-9999px"; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* */ }
  t.remove(); return ok;
}
const markdown = (a) => treeMarkdown(a, node, has);

/** 改這一頁，之後重畫並給「復原」。 */
function change(fn, msg, sel) {
  store.change(docKey(), (d) => fn(d.n));
  if (sel) ui.sel = sel;
  render(); app.emit("counted"); toast(msg, true);
  hitOf(ui.sel)?.focus({ preventScroll: true });
}

/* ---------- 各個動作 ---------- */
const acts = {
  async copy(a) {
    const tree = grab(a, true);
    if (!count(tree)) return toast(t("這一格是空的"));
    clip = { tree, from: name(a) };
    const more = count(tree) - (tree["1"] ? 1 : 0);
    await toClipboard(markdown(a));
    toast(more ? t("已複製「{0}」和下面 {1} 格，到別格按右鍵就能貼上", clip.from, more) : t("已複製「{0}」，到別格按右鍵就能貼上", clip.from));
  },
  paste(a) {
    if (!clip) return;
    if (!fitsAt(clip.tree, a)) return toast(t("放不下：貼上後會超過 12 層"));
    const was = empty(a);
    change((n) => { dropTree(n, a); putTree(n, a, clip.tree); }, was ? t("已貼上「{0}」", clip.from) : t("已用「{0}」取代這一格", clip.from));
  },
  append(a) {
    if (!clip) return;
    const r = clip.tree["1"] ?? { t: "", b: "" }, add = [r.t, r.b].filter((s) => s?.trim()).join("\n");
    if (!add) return toast(t("複製的那一格沒有文字"));
    change((n) => { const x = node(a); n[a] = { ...x, b: x.b.trim() ? x.b.replace(/\n+$/, "") + "\n" + add : add }; }, t("已把「{0}」的內容加到這一格", clip.from));
  },
  edit(a) { select(a, true); },
  color(a, k) {
    change((n) => { const x = node(a); delete x.c; if (k) x.c = k; if (blankNode(x) && !k) delete n[a]; else n[a] = x; }, k ? t("顏色改成{0}", COLORS.find(([c]) => c === k)[1]) : t("已拿掉顏色"));
  },
  swap(a, b) {
    const x = grab(a), y = grab(b);
    change((n) => { dropTree(n, a); dropTree(n, b); putTree(n, b, x); putTree(n, a, y); }, t("「{0}」和「{1}」交換了位置", name(a), name(b)), b);
  },
  down(a, b) {
    const slot = childAddrs(b).find((x) => x !== b && empty(x)), tree = grab(a);
    if (!slot) return toast(t("「{0}」的九宮已經滿了", name(b)));
    if (!fitsAt(tree, slot)) return toast(t("放不下：移過去會超過 12 層"));
    const what = name(a), where = name(b);
    change((n) => { dropTree(n, a); putTree(n, slot, tree); }, t("「{0}」已移到「{1}」的下一層", what, where), a);
  },
  up(a) {
    const p = parentAddr(a), g = parentAddr(p), slot = childAddrs(g).find((x) => x !== g && empty(x)), tree = grab(a);
    if (!slot) return toast(t("上一層的九宮已經滿了"));
    const what = name(a);
    change((n) => { dropTree(n, a); putTree(n, slot, tree); }, t("「{0}」已移到上一層", what), a);
  },
  open(a) { goRoot(a); },
  async text(a) { toast((await toClipboard(markdown(a))) ? t("這一格和下層的文字已複製") : t("這個瀏覽器不允許複製")); },
  clear(a) {
    const n = count(grab(a));
    change((x) => dropTree(x, a), n > 1 ? t("已清空「{0}」和下面 {1} 格", name(a), n - 1) : t("已清空「{0}」", name(a)));
  },
};

/* ---------- 選單 ---------- */
const item = (act, text, o = {}) => `<button role="menuitem" data-m="${act}"${o.arg ? ` data-arg="${o.arg}"` : ""}${o.off ? " disabled" : ""}${o.cls ? ` class="${o.cls}"` : ""}>${text}${o.more ? '<span class="more">›</span>' : ""}${o.note ? `<small>${esc(o.note)}</small>` : ""}</button>`;
const line = '<hr>';
function mainItems(a) {
  const mid = a === ui.root, top = a === "1", sibs = mid ? [] : childAddrs(parentAddr(a)).filter((x) => x !== a && x !== parentAddr(a));
  const canUp = !mid && parentAddr(a) !== "1" && childAddrs(parentAddr(parentAddr(a))).some((x) => x !== parentAddr(parentAddr(a)) && empty(x));
  const filled = count(grab(a, true)) > 0;
  return [
    `<p class="who">${spot(a) && !mid ? spot(a) + " " : ""}${esc(name(a))}</p>`,
    item("copy", t("複製整格"), { note: t("連同下面的九宮"), off: !filled }),
    item("paste", clip ? t("貼上「{0}」", esc(clip.from)) : t("貼上"), { off: !clip, note: clip ? (empty(a) ? t("放進這一格") : t("取代這一格和它的下層")) : t("先在別格按「複製整格」") }),
    item("append", t("附加內容到這格"), { off: !clip, note: clip ? t("只加文字，不動這格原本的內容") : "" }),
    item("edit", t("編輯")),
    item("colors", t("顏色"), { more: true }),
    line,
    item("swaps", t("交換位置"), { more: true, off: !sibs.length }),
    item("downs", t("移到下一層"), { more: true, off: !sibs.length }),
    parentAddr(a) !== "1" && !mid ? item("up", t("移到上一層"), { off: !canUp, note: canUp ? "" : t("上一層已經滿了") }) : "",
    !mid && canOpen(a) ? item("open", t("展開成新的九宮")) : "",
    line,
    item("text", t("複製完整內容"), { note: t("文字（Markdown），可貼到別的 App"), off: !filled }),
    top ? "" : item("clear", t("清空這格"), { cls: "warn", off: !filled, note: t("連同下層，可以復原") }),
  ].join("");
}
function subItems(a, which) {
  const head = `<button role="menuitem" data-m="main" class="backto">‹ ${which === "colors" ? t("顏色") : which === "swaps" ? t("和哪一格交換？") : t("移到哪一格的下一層？")}</button>`;
  if (which === "colors") {
    const now = doc().n?.[a]?.c ?? "";
    return head + `<div class="swatches">${COLORS.map(([k, x]) => `<button role="menuitemradio" aria-checked="${now === k}" data-m="color" data-arg="${k}" data-k="${k}" title="${x}"><i></i><span>${x}</span></button>`).join("")}</div>` + item("color", t("不要顏色"), { arg: "" });
  }
  const sibs = childAddrs(parentAddr(a)).filter((x) => x !== a && x !== parentAddr(a));
  return head + sibs.map((b) => {
    const full = which === "downs" && !childAddrs(b).some((x) => x !== b && empty(x));
    return item(which === "swaps" ? "swap" : "down", `<span class="spot">${spot(b)}</span>${esc(name(b))}`, { arg: b, off: full, note: full ? t("下一層已經滿了") : "" });
  }).join("");
}
function show(html) {
  menu.innerHTML = html;
  menu.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
}
function place(x, y) {
  menu.hidden = false; menu.style.left = "0px"; menu.style.top = "0px";
  const w = menu.offsetWidth, h = menu.offsetHeight, vw = innerWidth, vh = innerHeight;
  menu.style.left = Math.max(8, Math.min(x, vw - w - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, vh - h - 8)) + "px";
}
function open(a, x, y) {
  at = a; back = document.activeElement;
  menu.dataset.at = a;
  show(mainItems(a)); place(x, y);
  document.querySelectorAll(".menu-on").forEach((e) => e.classList.remove("menu-on"));
  document.querySelector(`[data-cell="${CSS.escape(a)}"], .g81 [data-hit="${CSS.escape(a)}"]`)?.classList.add("menu-on");
}
function close(refocus = true) {
  if (!menu || menu.hidden) return;
  menu.hidden = true; at = "";
  document.querySelectorAll(".menu-on").forEach((e) => e.classList.remove("menu-on"));
  if (refocus && back?.isConnected) back.focus({ preventScroll: true });
}
/** 指到的是不是樹狀九宮裡的一格；是的話回傳地址。 */
function target(el) {
  if (!chapter()?.tree?.() || ui.page === "six") return "";
  const c = el?.closest?.(".grid.tree [data-cell], .g81 [data-hit]");
  const a = c?.dataset.cell ?? c?.dataset.hit;
  return isAddr(a) && $("#left").contains(c) ? a : "";
}

export default {
  id: "cellmenu",
  setup() {
    menu = Object.assign(document.createElement("div"), { id: "cellmenu", hidden: true });
    menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", t("這一格的動作"));
    document.body.append(menu);

    document.addEventListener("contextmenu", (e) => {
      if (menu.contains(e.target)) return e.preventDefault();
      const a = target(e.target); if (!a) return close(false);
      e.preventDefault();
      // 鍵盤（選單鍵、Shift+F10）沒有滑鼠位置，就開在格子旁邊
      const r = e.target.getBoundingClientRect(), kb = e.clientX === 0 && e.clientY === 0;
      open(a, kb ? r.left + 16 : e.clientX, kb ? r.top + 16 : e.clientY);
    });
    // 手機長按
    let press = null, eaten = false;
    document.addEventListener("pointerdown", (e) => {
      if (menu.hidden === false && !menu.contains(e.target)) close(false);
      if (e.pointerType === "mouse") return;
      const a = target(e.target); if (!a) return;
      press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { eaten = true; navigator.vibrate?.(8); open(a, press.x, press.y); press = null; }, 520) };
    });
    const cancel = (e) => { if (press && (!e || e.type !== "pointermove" || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10)) { clearTimeout(press.t); press = null; } };
    document.addEventListener("pointermove", cancel); document.addEventListener("pointerup", () => cancel()); document.addEventListener("pointercancel", () => cancel());
    document.addEventListener("click", (e) => { if (eaten) { eaten = false; if (!menu.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } } }, true);

    menu.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-m]"); if (!b || b.disabled) return;
      const m = b.dataset.m, a = at;
      if (m === "main") return show(mainItems(a));
      if (m === "colors" || m === "swaps" || m === "downs") return show(subItems(a, m));
      close(false);
      acts[m]?.(a, b.dataset.arg);
    });
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll("button:not([disabled])")], i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus(); }
      if (e.key === "ArrowLeft" && menu.querySelector(".backto")) { e.preventDefault(); show(mainItems(at)); }
      if (e.key === "ArrowRight" && document.activeElement?.querySelector(".more")) { e.preventDefault(); document.activeElement.click(); }
    });
    for (const ev of ["resize", "hashchange", "blur"]) addEventListener(ev, () => close(false));
    $("#left").addEventListener("scroll", () => close(false), true);
    app.on("synced", () => close(false));
  },
};
