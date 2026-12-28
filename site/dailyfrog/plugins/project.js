// 章節「專案」：每個專案一棵九宮。
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc } from "../kernel/dom.js";
import { ui, docKey, go, landOn, drawNav, dialog, toast, readHash, render } from "../kernel/view.js";
import { nine, addr, node, board, headLine, findTree } from "../kernel/nine.js";
import { t } from "../kernel/i18n.js";

const boards = () => [...store.docs].filter(([k]) => k.startsWith("board:")).sort((a, b) => a[1].at - b[1].at);
const first = () => boards()[0]?.[0].slice(6);
const name = () => node("1").t || t("未命名專案");

const chapter = {
  ...nine,
  id: "project", name: "專案", keepSel: false, first: t("中心寫目標，外圍寫章節、步驟或面向"),
  route([a, b]) { ui.id = store.docs.has("board:" + a) ? a : first(); ui.root = addr(b); ui.page = ""; },
  key: () => (ui.id ? "board:" + ui.id : ""),
  at: (root) => ["project", ui.id, root],
  pages: () => (ui.id ? [...boards().map(([k, d]) => ({ go: "project/" + k.slice(6), label: d.n["1"]?.t || t("未命名"), on: k === docKey(), key: k, own: "delboard" })), { act: "newboard", label: t("新增專案"), short: "＋" }] : []),
  wide: () => (ui.id ? false : "one"),
  /** 復原後專案可能不在了。 */
  fix() { if (!store.docs.has("board:" + ui.id)) ui.id = first(); },
  left() {
    if (!ui.id) return `<div class="empty"><div class="mini" aria-hidden="true">${["章節", "步驟", "面向", "", "專案名稱", "", "", "", ""].map((x) => `<span>${x && t(x)}</span>`).join("")}</div><div><h1>${t("把一件事拆成九格")}</h1><p>${t("中心寫專案名稱，外圍八格寫章節、步驟或面向。每一格都能再展開成九宮。")}</p><button class="btn main" data-act="newboard">${t("新增第一個專案")}</button></div></div>`;
    return `${headLine(esc(name()), { long: true })}<div class="fill">${board()}</div>`;
  },
  titled(x) {
    if (ui.sel !== "1") return nine.titled(x);
    drawNav(); $(ui.root === "1" ? ".head h1" : ".crumbs button").textContent = x || t("未命名專案");
  },
  type: "board",
  find(id, d, hit) { findTree(d.n, "project/" + id, d.n["1"]?.t || t("未命名專案"), {}, hit); },
};

export default {
  id: "project",
  setup() {
    app.chapter(chapter);
    app.act("newboard", () => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      store.change("board:" + id, (d) => { d.at = Date.now(); d.n["1"] = { t: t("新專案"), b: "" }; });
      landOn({ sel: "1", edit: true });
      go("project", id);
    });
    // 從「工具」刪除目前這一個；從標籤的右鍵選單刪除指定的那一個
    app.act("delboard", (b) => { const key = b?.dataset.key ?? docKey(); dialog(`<h2>${t("刪除「{0}」？", esc(store.get(key).n["1"]?.t || t("未命名專案")))}</h2><p>${t("專案和裡面展開的每一層都會刪除。刪除後可以馬上復原，關閉網頁後就不行了。")}</p><div class="bar"><button class="btn" data-act="closedialog">${t("取消")}</button><button class="btn warn" data-act="dodelboard" data-key="${key}">${t("刪除專案")}</button></div>`); });
    app.act("dodelboard", (b) => {
      const { key } = b.dataset, here = key === docKey(); if (!store.docs.has(key)) return;
      store.remember([[key, store.docs.get(key)]]); store.typing = ""; store.put(key, null);
      if (here) { go("project"); readHash(); }
      render(); toast(t("專案已刪除"), true);
    });
    app.tool({ group: "danger", act: "delboard", label: t("刪除這個專案"), when: () => ui.ch === "project" && ui.id });
  },
};
