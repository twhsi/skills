// 章節「年」與「百年」。
import { app } from "../kernel/host.js";
import { ui, step } from "../kernel/view.js";
import { nine, addr, board, headLine, findTree } from "../kernel/nine.js";
import { today } from "./day.js";
import { DOMAINS } from "./week.js";

const AGES = { "1": "百年人生", "1.1": "0–19 歲", "1.2": "20–29 歲", "1.3": "30–39 歲", "1.4": "40–49 歲", "1.5": "50–59 歲", "1.6": "60–69 歲", "1.7": "70–79 歲", "1.8": "80–100 歲" };
const thisYear = () => today().slice(0, 4);
const defaults = (id) => ({ ...DOMAINS, "1": id + " 年計劃" });

const year = {
  ...nine,
  id: "year", name: "年", areas: true, first: "先寫這一年最想完成的事", defaults,
  route([a, b]) { ui.id = /^\d{4}$/.test(a) ? a : thisYear(); ui.root = addr(b); ui.page = ""; },
  key: () => "year:" + ui.id,
  at: (root) => ["year", ui.id, root],
  left: () => `${headLine(ui.id + " 年計劃", { long: true, step: step("year/" + (+ui.id - 1), "year/" + (+ui.id + 1), "年", ui.id === thisYear() ? "" : "回今年", "year/" + thisYear()) })}<div class="fill">${board()}</div>`,
  type: "year",
  find(id, d, hit) { findTree(d.n, "year/" + id, id + " 年", defaults(id), hit); },
};
const life = {
  ...nine,
  id: "life", name: "百年", first: "先寫想過的一生", defaults: () => AGES,
  route([a]) { ui.root = addr(a); ui.page = ""; },
  key: () => "life",
  at: (root) => ["life", root],
  left: () => `${headLine("百年人生計劃", { long: true })}<div class="fill">${board()}</div>`,
  type: "life",
  find(id, d, hit) { findTree(d.n, "life", "百年", AGES, hit); },
};
export default { id: "year-life", needs: ["day", "week"], setup() { app.chapter(year); app.chapter(life); } };
