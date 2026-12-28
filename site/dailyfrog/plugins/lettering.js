// 字體：工整（預設）、連筆、印刷體。樣子寫在 app.css 的 [data-font]、[data-face]。字型檔在 fonts/，用到哪一塊才下載哪一塊。
import { app } from "../kernel/host.js";
import { root, prefs } from "../kernel/dom.js";
import { t, lang } from "../kernel/i18n.js";

// 「連筆」只有繁體字，簡體和日文介面不提供，免得一句話裡混兩種字
const FONTS = { read: t("工整"), ...(lang === "zh-Hans" || lang === "ja" ? {} : { run: t("連筆") }), print: t("印刷體") }, FIRST = "read";
const now = () => (root.dataset.font === "print" ? "print" : root.dataset.face);
function set(f) {
  root.dataset.face = f = FONTS[f] ? f : FIRST; root.dataset.font = f === "print" ? "print" : "hand"; // 兩種手寫共用字級
  document.querySelectorAll("[data-set-font]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.setFont === f));
  app.emit("refit"); // 字的寬高變了，哪幾格放不下要重算
}

export default {
  id: "lettering",
  setup() {
    set(prefs.get("font"));
    document.fonts?.addEventListener("loadingdone", () => app.emit("refit")); // 新的字下載好了
    app.tool({ group: "look", html: () => `<div class="pick"><span>${t("字")}</span><div class="seg">${Object.entries(FONTS).map(([f, name]) => `<button data-set-font="${f}" aria-pressed="${now() === f}">${name}</button>`).join("")}</div></div>` });
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-set-font]"); if (b) { set(b.dataset.setFont); prefs.set("font", b.dataset.setFont); } });
  },
};
