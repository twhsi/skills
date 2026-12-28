// 搜尋所有頁面。每一章自己說明怎麼找（chapter.find）。
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc, MARK } from "../kernel/dom.js";
import { dialog } from "../kernel/view.js";
import { t } from "../kernel/i18n.js";

function run(q) {
  q = q.trim().toLowerCase();
  const out = [], finders = Object.fromEntries([...app.chapters.values()].filter((c) => c.type).flatMap((c) => [c.type].flat().map((x) => [x, c])));
  // to：落點。sel 是格子，at 是欄位的 id
  const hit = (raw, hash, label, to) => {
    const text = raw.split("\n").map((l) => l.replace(MARK, "")).join("\n"), i = text.toLowerCase().indexOf(q);
    if (i >= 0) out.push([hash, label, [text.slice(Math.max(0, i - 15), i), text.slice(i, i + q.length), text.slice(i + q.length, i + 50)], to]);
  };
  if (q) for (const [key, d] of store.docs) { const [type, id = ""] = key.split(":"); finders[type]?.find(id, d, hit); }
  $("#found").innerHTML = out.slice(0, 50).map(([h, l, [x, y, z], to]) => `<button data-go="${h}" data-to="${esc(JSON.stringify({ ...to, found: true }))}">${esc(x)}<mark>${esc(y)}</mark>${esc(z)}<small>${esc(l)}</small></button>`).join("") || (q ? `<p>${t("找不到。")}</p>` : "");
}
function open() {
  dialog(`<h2>${t("搜尋")}</h2><input type="search" id="q" aria-label="${t("搜尋內容")}" placeholder="${t("搜尋所有頁面")}"><div class="list" id="found"></div><div class="bar"><button class="btn" data-act="closedialog">${t("關閉")}</button></div>`);
  $("#q").focus();
}
export default {
  id: "search",
  setup() {
    app.act("search", open);
    app.keys = { ...app.keys, "/": open };
    document.addEventListener("input", (e) => e.target.id === "q" && run(e.target.value));
  },
};
