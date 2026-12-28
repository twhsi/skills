// 右鍵選單的外殼（手機長按、鍵盤選單鍵也能打開）：九宮格子和右側標籤共用。
import { $ } from "./dom.js";
import { app } from "./host.js";

export const item = (act, text, o = {}) => `<button role="menuitem" data-m="${act}"${o.arg ? ` data-arg="${o.arg}"` : ""}${o.off ? " disabled" : ""}${o.cls ? ` class="${o.cls}"` : ""}>${text}${o.more ? '<span class="more">›</span>' : ""}${o.note ? `<small>${o.note}</small>` : ""}</button>`;
export const line = "<hr>";

export async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* iframe 可能不允許，改用舊方法 */ }
  const t = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  t.style.cssText = "position:fixed;opacity:0;left:-9999px"; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* */ }
  t.remove(); return ok;
}

/** o：{ id, label, target(el) → 指到的東西（沒有就是空的）, items(東西, 哪一層) → html, subs: [子選單], mark(東西) → 要框起來的元素, run(動作, 東西, 參數), scroller } */
export function popup(o) {
  const menu = Object.assign(document.createElement("div"), { id: o.id, className: "ctx", hidden: true });
  let at = "", back = null;
  menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", o.label);
  document.body.append(menu);

  function show(which) {
    menu.innerHTML = o.items(at, which);
    menu.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
  }
  function open(a, x, y) {
    at = a; back = document.activeElement;
    show("main");
    menu.hidden = false; menu.style.left = "0px"; menu.style.top = "0px";
    menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + "px";
    menu.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    document.querySelectorAll(".menu-on").forEach((e) => e.classList.remove("menu-on"));
    o.mark(a)?.classList.add("menu-on");
  }
  function close(refocus = true) {
    if (menu.hidden) return;
    menu.hidden = true; at = "";
    document.querySelectorAll(".menu-on").forEach((e) => e.classList.remove("menu-on"));
    if (refocus && back?.isConnected) back.focus({ preventScroll: true });
  }

  document.addEventListener("contextmenu", (e) => {
    if (menu.contains(e.target)) return e.preventDefault();
    const a = o.target(e.target); if (!a) return close(false);
    e.preventDefault();
    // 鍵盤（選單鍵、Shift+F10）沒有滑鼠位置，就開在旁邊
    const r = e.target.getBoundingClientRect(), kb = e.clientX === 0 && e.clientY === 0;
    open(a, kb ? r.left + 16 : e.clientX, kb ? r.top + 16 : e.clientY);
  });
  // 手機長按
  let press = null, eaten = false;
  document.addEventListener("pointerdown", (e) => {
    eaten = false;
    if (!menu.hidden && !menu.contains(e.target)) close(false);
    if (e.pointerType === "mouse") return;
    const a = o.target(e.target); if (!a) return;
    press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { eaten = true; navigator.vibrate?.(8); open(a, press.x, press.y); press = null; }, 520) };
  });
  const cancel = (e) => { if (press && (!e || e.type !== "pointermove" || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10)) { clearTimeout(press.t); press = null; } };
  document.addEventListener("pointermove", cancel); document.addEventListener("pointerup", () => cancel()); document.addEventListener("pointercancel", () => cancel());
  document.addEventListener("click", (e) => { if (eaten) { eaten = false; if (!menu.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } } }, true);

  menu.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-m]"); if (!b || b.disabled) return;
    const m = b.dataset.m, a = at;
    if (m === "main" || o.subs?.includes(m)) return show(m);
    close(false);
    o.run(m, a, b.dataset.arg);
  });
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll("button:not([disabled])")], i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus(); }
    if (e.key === "ArrowLeft" && menu.querySelector(".backto")) { e.preventDefault(); show("main"); }
    if (e.key === "ArrowRight" && document.activeElement?.querySelector(".more")) { e.preventDefault(); document.activeElement.click(); }
  });
  for (const ev of ["resize", "hashchange", "blur"]) addEventListener(ev, () => close(false));
  $(o.scroller).addEventListener("scroll", () => close(false), true);
  app.on("synced", () => close(false));
}
