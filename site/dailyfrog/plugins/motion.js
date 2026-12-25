// 動畫：照紙本的動作來。只說明剛剛發生了什麼，一次、不超過半秒，而且從不擋住操作：
// 新的一頁一開始就在底下、可以按也可以打字，翻動的只是疊在上面的紙片（.stage 裡的複本，播完就丟）。
//   換日、換週、換年、換頁　沿著活頁環翻一張；往後翻向左，往前翻向右
//   換章　　　　　　　　　　一次翻過三張
//   展開九宮／回上一層　　　那一格的紙攤開成整頁／折回原來那一格
//   手機打開、收起書寫　　　一張紙沿左緣蓋上來、翻開收走
//   勾選、圈格子、吃掉青蛙　筆畫一次、青蛙跳一下
// 連按時縮短，不排隊。系統設定「減少動態效果」時全部關掉。
import { app } from "../kernel/host.js";
import { $, root, narrow } from "../kernel/dom.js";
import { ui, chapter, docKey } from "../kernel/view.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const on = () => !calm.matches && "ready" in root.dataset && !document.hidden;
const OUT = "cubic-bezier(.2,.75,.2,1)", LIFT = "cubic-bezier(.45,.05,.85,.6)", FALL = "cubic-bezier(.12,.5,.25,1)";
let pace = 1, last = 0;
function beat() { const t = performance.now(); pace = t - last < 420 ? 0.45 : 1; last = t; }
const move = (e, frames, ms, more) => e.animate(frames, { duration: ms * pace, easing: OUT, fill: "backwards", ...more, delay: (more?.delay ?? 0) * pace });

/* ---------- 紙片 ---------- */
let stage = null, timer = 0, veil = null;
function clear() { clearTimeout(timer); stage?.remove(); stage = null; veil?.cancel(); veil = null; }
/** 所有紙片都放在這裡，時間到整個拿掉；不靠動畫結束的事件。 */
function open(ms) {
  clear();
  stage = document.createElement("div"); stage.className = "stage"; stage.inert = true; stage.setAttribute("aria-hidden", "true");
  $("#spread").append(stage); timer = setTimeout(clear, ms * pace + 40);
  return stage;
}
const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const HOOKS = ["id", "data-hit", "data-cell", "data-go", "data-enter", "data-act", "data-line", "data-tick", "data-day", "data-rate", "data-six", "data-nav", "data-step", "data-all"];
/** 拍下一頁現在的樣子：複本、位置、捲到哪裡。 */
function photo(page) {
  if (!page || page.hidden || !page.offsetWidth) return null;
  const copy = page.cloneNode(true), all = [page, ...page.querySelectorAll("*")], twins = [copy, ...copy.querySelectorAll("*")], rolls = [];
  all.forEach((e, i) => { if (e.scrollTop || e.scrollLeft) rolls.push([twins[i], e.scrollTop, e.scrollLeft]); });
  twins.forEach((e) => { for (const h of HOOKS) e.removeAttribute(h); });
  copy.classList.add("leaf");
  // 換章後 <html> 的顏色會變，複本要留著原本那一章的
  const own = getComputedStyle(root); for (const v of ["--z", "--t"]) copy.style.setProperty(v, own.getPropertyValue(v));
  return { copy, rolls, ...box(page), cells: Object.fromEntries([...page.querySelectorAll(".grid [data-cell]")].map((c) => [c.dataset.cell, box(c)])), grid: page.querySelector(".grid.tree") && box(page.querySelector(".grid.tree")) };
}
/** 把一張照片（或一張空白紙）裁成某個範圍，放上舞台。 */
function sheet(shot, area, side) {
  const s = box($("#spread")), wrap = document.createElement("div");
  wrap.className = "cut";
  Object.assign(wrap.style, { left: area.x - s.x + "px", top: area.y - s.y + "px", width: area.w + "px", height: area.h + "px" });
  const p = shot ? shot.copy.cloneNode(true) : document.createElement("div");
  if (!shot) p.className = side === "right" ? "page note leaf blank" : "page left leaf blank";
  const at = shot ?? area;
  Object.assign(p.style, { left: at.x - area.x + "px", top: at.y - area.y + "px", width: at.w + "px", height: at.h + "px" });
  wrap.append(p); stage.append(wrap);
  if (shot) { const from = [shot.copy, ...shot.copy.querySelectorAll("*")], to = [p, ...p.querySelectorAll("*")]; for (const [e, t, l] of shot.rolls) { const n = to[from.indexOf(e)]; n.scrollTop = t; n.scrollLeft = l; } }
  return wrap;
}
function shade(wrap, frames, ms, more) { const i = document.createElement("i"); i.className = "shade"; i.style.opacity = 0; wrap.append(i); move(i, frames.map((opacity) => ({ opacity })), ms, more); }
const turnAt = (a, skew = 0) => ({ transform: `perspective(${narrow.matches ? 3200 : 1900}px) rotateY(${a}deg) skewY(${skew}deg)` });

/* ---------- 翻頁 ---------- */
/** 攤開的兩頁：中縫在哪裡。 */
function halves() {
  const s = box($("#spread")), split = parseFloat(getComputedStyle($("#spread")).gridTemplateColumns) || s.w * 0.587;
  return { left: { ...s, w: split }, right: { ...s, x: s.x + split, w: s.w - split } };
}
/** 某一側畫的是什麼：右頁沒有內容、左頁也沒跨過來，就是空白紙。 */
const face = (p, side) => (side === "left" ? p.L : p.N ?? (p.L?.copy.classList.contains("two") ? p.L : null));
/** dir 1 往後翻、-1 往前翻；count 一次翻幾張。 */
function turn(was, dir, count = 1) {
  if (narrow.matches) return turnOne(was.L, dir, count);
  const now = { L: photo($("#left")), N: photo($("#note")) }, gap = 60, up = 190, down = 270, total = up + down + gap * (count - 1);
  const { left, right } = halves(), [from, to] = dir > 0 ? [right, left] : [left, right], names = dir > 0 ? ["right", "left"] : ["left", "right"];
  open(total);
  // 要被蓋住的那一頁：在紙落下之前，先留著原本的樣子
  const old = sheet(face(was, names[1]), to, names[1]);
  shade(old, [0, 0, 0.34, 0], total, { easing: "linear" });
  const under = sheet0(from); shade(under, [0.34, 0.2, 0], up + 120, { easing: "linear" });
  for (let i = 0; i < count; i++) {
    const back = sheet(i === count - 1 ? face(now, names[1]) : null, to, names[1]);
    back.style.transformOrigin = dir > 0 ? "100% 50%" : "0 50%"; back.style.zIndex = 20 + i;
    move(back, [turnAt(90 * dir, 0), turnAt(38 * dir, -1.2 * dir), turnAt(0, 0)], down, { delay: up + gap * i, easing: FALL, fill: "both" });
    shade(back, [0.4, 0], down, { delay: up + gap * i, fill: "both" });
  }
  for (let i = count - 1; i >= 0; i--) {
    const front = sheet(i ? null : face(was, names[0]), from, names[0]);
    front.style.transformOrigin = dir > 0 ? "0 50%" : "100% 50%"; front.style.zIndex = 20 - i;
    move(front, [turnAt(0, 0), turnAt(-40 * dir, -1.6 * dir), turnAt(-90 * dir, 0)], up, { delay: gap * i, easing: LIFT, fill: "both" });
    shade(front, [0, 0.32], up, { delay: gap * i, fill: "both" });
  }
}
/** 只放陰影、不放紙的範圍。 */
function sheet0(area) { const w = sheet(null, area, "left"); w.firstChild.remove(); return w; }
/** 手機只有一頁：沿著左緣翻開或翻回來。 */
function turnOne(old, dir, count = 1, now = photo($("#left"))) {
  if (!old || !now) return;
  const ms = 300, gap = 55;
  open(ms + gap * (count - 1));
  if (dir > 0) for (let i = count - 1; i >= 0; i--) {
    const p = sheet(i ? null : old, old, "left"); p.style.transformOrigin = "0 50%";
    move(p, [turnAt(0), turnAt(-34, -1.4), turnAt(-92)], ms, { delay: gap * i, easing: "cubic-bezier(.4,.1,.5,1)", fill: "both" });
    shade(p, [0, 0.3], ms, { delay: gap * i, fill: "both" });
  } else {
    sheet(old, old, "left");
    for (let i = 0; i < count; i++) {
      const p = sheet(i === count - 1 ? now : null, now, "left"); p.style.transformOrigin = "0 50%";
      move(p, [turnAt(-92), turnAt(-30, -1.4), turnAt(0)], ms, { delay: gap * i, easing: FALL, fill: "both" });
      shade(p, [0.3, 0], ms, { delay: gap * i, fill: "both" });
    }
  }
}
/** 手機的書寫頁蓋滿整個畫面：打開是一張紙沿左緣蓋上來，收起是同一張紙翻開。底下的紙頁、標籤都不動。 */
function writing(note, opening) {
  if (!note) return;
  const ms = opening ? 300 : 260;
  open(ms);
  const p = sheet(note, note, "right"), way = [turnAt(-92), turnAt(-32, -1), turnAt(0)], dim = [0.3, 0];
  p.style.transformOrigin = "0 50%"; p.style.borderRadius = "0";
  if (!opening) { way.reverse(); dim.reverse(); }
  move(p, way, ms, { easing: opening ? FALL : "cubic-bezier(.4,.1,.6,1)", fill: "both" });
  shade(p, dim, ms, { fill: "both" });
  // 真的書寫頁已經可以打字，紙落下前先看不見，才看得到底下那一頁
  if (opening) veil = move($("#note"), [{ opacity: 0 }, { opacity: 0 }], ms, { easing: "linear" });
}

/* ---------- 展開與折回 ---------- */
function unfold(was, into) {
  const page = box($("#left")), now = photo($("#left")), big = into ? now : was.L, cell = into ? was.L?.cells[ui.root] : now?.cells[ui.sel];
  if (!big?.grid || !cell) return turn(was, into ? 1 : -1);
  const ms = into ? 340 : 280, g = big.grid;
  open(ms);
  if (into) { const under = sheet(was.L, g, "left"); shade(under, [0, 0.16], ms, { fill: "both" }); }
  const holder = sheet0(page), slip = document.createElement("div"); slip.className = "slip leaf";
  Object.assign(slip.style, { left: g.x - page.x + "px", top: g.y - page.y + "px", width: g.w + "px", height: g.h + "px" });
  const copy = big.copy.querySelector(".grid").cloneNode(true); slip.append(copy); holder.append(slip);
  const small = { transform: `translate(${cell.x - g.x}px,${cell.y - g.y}px) scale(${cell.w / g.w},${cell.h / g.h})` }, full = { transform: "none" };
  if (into) move(slip, [{ ...small, opacity: 0.6 }, { opacity: 1, offset: 0.25 }, { ...full, opacity: 1 }], ms, { easing: "cubic-bezier(.3,.6,.15,1)", fill: "both" });
  else move(slip, [{ ...full, opacity: 1 }, { opacity: 1, offset: 0.7 }, { ...small, opacity: 0 }], ms, { easing: "cubic-bezier(.4,0,.25,1)", fill: "both" });
}

/* ---------- 什麼時候動 ---------- */
let was = null;
const place = (id) => [...app.chapters.keys()].indexOf(id);
/** 小標籤和專案的前後，照畫面上的順序。 */
const spot = () => (chapter().pages?.() ?? []).findIndex((p) => p.on);

function arrived(from) {
  const w = was; was = null;
  if (!w || !on()) return;
  const key = docKey(), closed = from.open && !ui.open;
  if (from.ch !== ui.ch) { beat(); return turn(w, place(ui.ch) > place(from.ch) ? 1 : -1, pace < 1 ? 1 : 3); }
  if (closed && w.N && narrow.matches) { beat(); return writing(w.N, false); }
  if (from.key !== key || from.page !== ui.page) {
    const now = spot(), dir = ui.ch !== "project" && from.key !== key ? (key > from.key ? 1 : -1) : now >= w.spot ? 1 : -1;
    beat(); return turn(w, dir);
  }
  if (from.root === ui.root) return;
  beat();
  if (ui.root.startsWith(from.root + ".")) unfold(w, true); else if (from.root.startsWith(ui.root + ".")) unfold(w, false); else turn(w, 1);
}
/** 手機：點一格，翻到書寫那一頁。 */
function opened() {
  const w = was; was = null; if (!w || !on()) return;
  beat(); writing(photo($("#note")), true);
}
/** 換一格寫：紙不動，字像墨水一樣浮出來。 */
function picked() {
  if (!on()) return;
  beat();
  for (const e of document.querySelectorAll("#note .sheet, #note .where > :first-child, #title")) move(e, [{ opacity: 0.15 }, { opacity: 1 }], 190, { easing: "ease-out" });
}
/** 吃掉青蛙：便利貼被筆壓了一下，青蛙跳一次。 */
function eaten(row) {
  if (!on()) return;
  pace = 1;
  const frog = row.querySelector("svg");
  move(row, [{ transform: "none" }, { transform: "translateY(1.5px) scale(.995)" }, { transform: "none" }], 170, { delay: 60, easing: "ease-out" });
  move(frog, [{ transform: "none" }, { transform: "translateY(-9px) scale(.97,1.06)", offset: 0.45 }, { transform: "none" }], 340, { delay: 120, easing: "ease-in-out" });
}

export default {
  id: "motion",
  setup() {
    app.on("leaving", () => { was = on() ? { L: photo($("#left")), N: photo($("#note")), root: ui.root, spot: spot() } : null; clear(); });
    app.on("arrived", arrived);
    app.on("opened", opened);
    app.on("picked", picked);
    app.on("eaten", eaten);
    app.on("print", (yes) => { if (yes) { clear(); document.getAnimations().forEach((a) => a.cancel()); } });
    addEventListener("resize", clear);
  },
};
