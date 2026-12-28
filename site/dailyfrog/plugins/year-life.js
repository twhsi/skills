// 章節「年」與「百年」。
import { app } from "../kernel/host.js";
import { ui, doc, step } from "../kernel/view.js";
import { nine, addr, board, headLine, findTree } from "../kernel/nine.js";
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

const year = {
  ...nine,
  id: "year", name: "年", areas: (k) => (doc().v === 2 ? COLOR[k] : k), first: t("先寫這一年最想完成的事"), defaults: (id) => defaults(id, doc()),
  route([a, b]) { ui.id = /^\d{4}$/.test(a) ? a : thisYear(); ui.page = b === "visual" ? b : ""; ui.root = visual() ? "1" : addr(b); },
  pages: () => [["", "年計劃"], ["/visual", "視覺年計劃"]].map(([p, label]) => ({ go: "year/" + ui.id + p, label: t(label), on: visual() === !!p })),
  tree: () => !visual(), wide: () => (visual() ? "both" : false),
  order: () => (visual() ? [] : nine.order()), start: () => (visual() ? "" : ui.root),
  key: () => "year:" + ui.id,
  at: (root) => ["year", ui.id, root],
  left() {
    const to = (y) => `year/${y}${visual() ? "/visual" : ""}`, turn = step(to(+ui.id - 1), to(+ui.id + 1), "年", ui.id === thisYear() ? "" : t("回今年"), to(thisYear()));
    if (visual()) return `<div class="head"><h1>${t("視覺年計劃")}<small>${ui.id}–${+ui.id + 1}</small></h1>${turn}</div><div class="fill">${visualPage(ui.id)}</div>`;
    return `${headLine(t("{0} 年計劃", ui.id), { long: true, step: turn })}<div class="fill">${board()}</div>`;
  },
  markdown: () => (visual() ? `# ${t("視覺年計劃")} ${ui.id}–${+ui.id + 1}\n` : nine.markdown()),
  type: "year",
  find(id, d, hit) { findTree(d.n, "year/" + id, t("{0} 年", id), defaults(id, d), hit); },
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
export default { id: "year-life", needs: ["day", "week", "visual"], setup() { app.chapter(year); app.chapter(life); } };
