// 紙：米紙、白紙、黑紙。樣子寫在 app.css 的 [data-paper]，這裡只管切換和記住。
import { app } from "../kernel/host.js";
import { $, icon, root, prefs, PREFIX } from "../kernel/dom.js";
import { t } from "../kernel/i18n.js";

export const PAPERS = { cream: [t("米紙"), "#2b4a3f"], clean: [t("白紙"), "#2b4a3f"], dark: [t("黑紙"), "#221c19"] }; // 名稱、封面色（手機狀態列）
const FIRST = "cream";
let light = FIRST; // 從黑紙換回來時用哪一種

function set(p) {
  root.dataset.paper = p = PAPERS[p] ? p : FIRST; if (p !== "dark") light = p;
  $('meta[name="theme-color"]').content = PAPERS[p][1];
  $("#tone").innerHTML = p === "dark" ? icon("sun") + PAPERS[light][0] : icon("moon") + t("黑紙");
  document.querySelectorAll("[data-set-paper]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.setPaper === p));
}
/** 改版前預設黑紙。已經用過、但沒選過紙色的人維持黑紙；第一次來的人用米紙。決定後記住，之後不再改。 */
function first() {
  const p = prefs.get("paper");
  if (p) return p;
  let used = false;
  try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(PREFIX)) { used = true; break; } } catch { /* 存不了就用預設 */ }
  const pick = used ? "dark" : FIRST;
  prefs.set("paper", pick);
  return pick;
}
function keep(p) { set(p); prefs.set("paper", p); prefs.set("paper-light", light); }

export default {
  id: "papers",
  setup() {
    if (prefs.get("paper-light") === "clean") light = "clean";
    set(first());
    app.act("paper", () => keep(root.dataset.paper === "dark" ? light : "dark"));
    app.tool({ group: "look", html: () => `<div class="pick"><span>${t("紙")}</span><div class="seg">${Object.entries(PAPERS).map(([p, [name]]) => `<button data-set-paper="${p}" aria-pressed="${root.dataset.paper === p}"><i class="swatch" data-paper="${p}"></i>${name}</button>`).join("")}</div></div>` });
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-set-paper]"); if (b) keep(b.dataset.setPaper); });
  },
};
