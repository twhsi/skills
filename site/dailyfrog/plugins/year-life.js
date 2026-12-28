// 章節「年」與「百年」。「年」裡除了年計劃和視覺年計劃，還有 Business Plan 和自己加的九宮頁：
// 每一年各自一份，存成 "page:2026-bp"、"page:2026-<代號>"：{ n, at }。
import { cleanDoc } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc } from "../kernel/dom.js";
import { ui, doc, docKey, step, go, landOn, drawNav, render, dialog, toast } from "../kernel/view.js";
import { nine, addr, node, board, headLine, findTree } from "../kernel/nine.js";
import { today } from "./day.js";
import { DOMAINS } from "./week.js";
import { t } from "../kernel/i18n.js";
import { visualPage } from "./visual.js";

const said = (o) => Object.fromEntries(Object.entries(o).map(([a, x]) => [a, t(x)]));
const AGES = said({ "1": "百年人生", "1.1": "0–19 歲", "1.2": "20–29 歲", "1.3": "30–39 歲", "1.4": "40–49 歲", "1.5": "50–59 歲", "1.6": "60–69 歲", "1.7": "70–79 歲", "1.8": "80–100 歲" });
const thisYear = () => today().slice(0, 4);
/** 八個領域照松村寧雄的排法：A 在正下方，B 左、C 上、D 右，再從左下順時針繞四個角。 */
const AREAS = said({ "1.1": "健康", "1.2": "事業", "1.3": "財務", "1.4": "家庭", "1.5": "社群", "1.6": "內在", "1.7": "學習", "1.8": "休閒" });
/** 每個領域維持原本的顏色，只是換了位置（數字是 app.css 的 --k1…--k8）。 */
const COLOR = { 1: "6", 2: "3", 3: "7", 4: "2", 5: "4", 6: "5", 7: "1", 8: "8" };
const defaults = (id, d) => ({ ...(d.v === 2 ? AREAS : DOMAINS), "1": t("{0} 年計劃", id) });
const visual = () => ui.page === "visual";

const PLAN = "bp";
const PLAN_CELLS = said({ "1": "Business Plan", "1.1": "經營理念", "1.2": "年度重點方針", "1.3": "財務法律", "1.4": "人才育成", "1.5": "老新顧客", "1.6": "產品", "1.7": "演講／媒體策略", "1.8": "行銷" });
store.type(/^page:\d{4}-[a-z0-9]{1,40}$/, (key, d) => ({ n: cleanDoc(key, d).n, at: Number.isFinite(d?.at) ? d.at : 0 }));
/** 現在是不是九宮頁（Business Plan 或自己加的），以及是不是自己加的。 */
const extra = () => !!ui.page && !visual();
const own = () => extra() && ui.page !== PLAN;
const pageKey = (y, p) => `page:${y}-${p}`;
const ownPages = (y) => [...store.docs].filter(([k]) => k.startsWith(`page:${y}-`) && k !== pageKey(y, PLAN)).sort((a, b) => a[1].at - b[1].at);
const pageName = () => (own() ? node("1").t || t("未命名") : t("Business Plan"));

const year = {
  ...nine,
  id: "year", name: "年", areas: (k) => (extra() ? "" : doc().v === 2 ? COLOR[k] : k),
  get first() { return extra() ? t("中心寫目標，外圍寫章節、步驟或面向") : t("先寫這一年最想完成的事"); },
  defaults: (id) => (own() ? {} : extra() ? PLAN_CELLS : defaults(id, doc())),
  route([a, b, c]) {
    ui.id = /^\d{4}$/.test(a) ? a : thisYear();
    ui.page = b === "visual" || b === PLAN || store.docs.has(pageKey(ui.id, b)) ? b : "";
    ui.root = visual() ? "1" : addr(ui.page ? c : b);
  },
  pages: () => [
    ...[
      ["", t("年計劃"), { key: "year:" + ui.id, defs: defaults(ui.id, store.get("year:" + ui.id)) }], ["visual", t("視覺年計劃")],
      [PLAN, t("Business Plan"), { key: pageKey(ui.id, PLAN), defs: PLAN_CELLS, wipe: true }],
      ...ownPages(ui.id).map(([k, d]) => [k.slice(10), d.n["1"]?.t || t("未命名"), { key: k, own: "delpage" }]),
    ].map(([p, label, more]) => ({ go: "year/" + ui.id + (p && "/" + p), label, on: ui.page === p, ...more })),
    { act: "newpage", label: t("新增九宮頁"), short: "＋" },
  ],
  /** 復原後自己加的那一頁可能不在了。 */
  fix() { if (own() && !store.docs.has(docKey())) { ui.page = ""; ui.root = ui.sel = "1"; } },
  tree: () => !visual(), wide: () => (visual() ? "both" : false),
  order: () => (visual() ? [] : nine.order()), start: () => (visual() ? "" : ui.root),
  key: () => (extra() ? pageKey(ui.id, ui.page) : "year:" + ui.id),
  at: (root) => ["year", ui.id, ui.page, root],
  titled(x) {
    if (!own() || ui.sel !== "1") return nine.titled(x);
    drawNav(); (ui.root === "1" ? $(".head h1").firstChild : $(".crumbs button")).textContent = x || t("未命名");
  },
  left() {
    const to = (y) => `year/${y}${ui.page && !own() ? "/" + ui.page : ""}`, turn = step(to(+ui.id - 1), to(+ui.id + 1), "年", ui.id === thisYear() ? "" : t("回今年"), to(thisYear()));
    if (visual()) return `<div class="head"><h1>${t("視覺年計劃")}<small>${ui.id}–${+ui.id + 1}</small></h1>${turn}</div><div class="fill">${visualPage(ui.id)}</div>`;
    if (extra()) return `${headLine(esc(pageName()), { long: true, small: `<small>${ui.id}</small>`, step: turn })}<div class="fill">${board()}</div>`;
    return `${headLine(t("{0} 年計劃", ui.id), { long: true, step: turn })}<div class="fill">${board()}</div>`;
  },
  markdown: () => (visual() ? `# ${t("視覺年計劃")} ${ui.id}–${+ui.id + 1}\n` : nine.markdown()),
  type: ["year", "page"],
  find(id, d, hit) {
    const y = id.slice(0, 4), p = id.slice(5), name = t("{0} 年", y);
    if (!p) return findTree(d.n, "year/" + y, name, defaults(y, d), hit);
    findTree(d.n, `year/${y}/${p}`, `${name}・${p === PLAN ? t("Business Plan") : d.n["1"]?.t || t("未命名")}`, p === PLAN ? PLAN_CELLS : {}, hit);
  },
};
const life = {
  ...nine,
  id: "life", name: "百年", first: t("先寫想過的一生"), defaults: () => AGES,
  route([a]) { ui.root = addr(a); ui.page = ""; },
  key: () => "life",
  at: (root) => ["life", root],
  left: () => `${headLine(t("百年人生計劃"), { long: true })}<div class="fill">${board()}</div>`,
  type: "life",
  find(id, d, hit) { findTree(d.n, "life", t("百年"), AGES, hit); },
};
export default { id: "year-life", needs: ["day", "week", "visual"], setup() {
  app.chapter(year); app.chapter(life);
  app.act("newpage", () => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    store.change(pageKey(ui.id, id), (d) => { d.at = Date.now(); d.n["1"] = { t: t("新九宮頁"), b: "" }; });
    landOn({ sel: "1", edit: true });
    go("year", ui.id, id);
  });
  // 從「工具」刪除目前這一頁；從標籤的右鍵選單刪除指定的那一頁
  app.act("delpage", (b) => { const key = b?.dataset.key ?? docKey(); dialog(`<h2>${t("刪除「{0}」？", esc(store.get(key).n["1"]?.t || t("未命名")))}</h2><p>${t("這一頁和裡面展開的每一層都會刪除。刪除後可以馬上復原，關閉網頁後就不行了。")}</p><div class="bar"><button class="btn" data-act="closedialog">${t("取消")}</button><button class="btn warn" data-act="dodelpage" data-key="${key}">${t("刪除九宮頁")}</button></div>`); });
  app.act("dodelpage", (b) => {
    const { key } = b.dataset, here = key === docKey(); if (!store.docs.has(key)) return;
    store.remember([[key, store.docs.get(key)]]); store.typing = ""; store.put(key, null);
    if (here) go("year", ui.id); else render();
    toast(t("九宮頁已刪除"), true);
  });
  app.tool({ group: "danger", act: "delpage", label: t("刪除這個九宮頁"), when: () => ui.ch === "year" && own() });
} };
