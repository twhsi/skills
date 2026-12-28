// 右側標籤的右鍵選單（手機長按）：打開、改名、複製一份、前後移動、複製文字、刪除。
// 章節在 pages() 裡交代每個標籤：key 是存在哪一頁；own 是自己加的（能改名、移動、刪除），
// 值是刪除用的動作名稱；defs 是預設標題；wipe 是固定標籤但可以清空內容。
import { treeMarkdown } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc } from "../kernel/dom.js";
import { chapter, go, landOn, render, toast } from "../kernel/view.js";
import { item, line, popup, toClipboard } from "../kernel/menu.js";
import { t } from "../kernel/i18n.js";

const own = () => chapter().pages().filter((p) => p.own);
const page = (path) => chapter().pages().find((p) => p.go === path);
const jump = (path) => go(...path.split("/"));

/** 依新的順序重排，一次復原。原本的先後數字夠用就沿用，重複時才重新編號。 */
function arrange(keys, fresh = {}) {
  const docs = keys.map((k) => fresh[k] ?? store.docs.get(k));
  let ats = docs.map((d) => d.at).sort((a, b) => a - b);
  if (ats.some((x, i) => i && x <= ats[i - 1])) ats = ats.map((_, i) => i + 1);
  const changed = keys.map((k, i) => [k, { ...structuredClone(docs[i]), at: ats[i] }]).filter(([k, d]) => fresh[k] || d.at !== store.docs.get(k).at);
  store.remember(changed.map(([k]) => [k, store.docs.get(k)])); store.typing = "";
  for (const [k, d] of changed) store.put(k, d);
}
function shift(p, n) {
  const keys = own().map((x) => x.key), i = keys.indexOf(p.key);
  if (i < 0 || !keys[i + n]) return;
  [keys[i], keys[i + n]] = [keys[i + n], keys[i]];
  arrange(keys); render(); toast(t("「{0}」已移動", p.label), true);
}
const acts = {
  open: (p) => jump(p.go),
  rename(p) { landOn({ sel: "1", edit: true }); jump(p.go); },
  copy(p) {
    const keys = own().map((x) => x.key), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const base = p.key.startsWith("page:") ? p.key.slice(0, 10) : p.key.slice(0, p.key.indexOf(":") + 1), key = base + id, d = structuredClone(store.get(p.key));
    d.n["1"] = { ...d.n["1"], t: t("{0} 副本", p.label), b: d.n["1"]?.b ?? "" };
    keys.splice(keys.indexOf(p.key) + 1, 0, key);
    arrange(keys, { [key]: d });
    jump(p.go.slice(0, p.go.lastIndexOf("/") + 1) + id); toast(t("已複製「{0}」", p.label), true);
  },
  before: (p) => shift(p, -1),
  after: (p) => shift(p, 1),
  async text(p) {
    const { n } = store.get(p.key), node = (a) => ({ t: n[a]?.t ?? p.defs?.[a] ?? "", b: n[a]?.b ?? "" });
    const has = (a) => Object.keys(n).some((k) => k.startsWith(a + ".") && (n[k].t || n[k].b));
    toast((await toClipboard(treeMarkdown("1", node, has))) ? t("這一頁已複製") : t("這個瀏覽器不允許複製"));
  },
  remove: (p) => app.acts[p.own]({ dataset: { key: p.key } }),
  wipe(p) {
    store.remember([[p.key, store.docs.get(p.key)]]); store.typing = "";
    store.put(p.key, null); render(); toast(t("已清空「{0}」", p.label), true);
  },
};
function items(path) {
  const p = page(path); if (!p) return "";
  const all = own(), i = all.findIndex((x) => x.key === p.key), empty = !!p.key && !store.docs.has(p.key);
  return [
    `<p class="who">${esc(p.label)}</p>`,
    item("open", t("打開")),
    p.own ? item("rename", t("改名")) + item("copy", t("複製一份"), { note: t("連同裡面的每一層") }) + line + item("before", t("往前移"), { off: i === 0 }) + item("after", t("往後移"), { off: i === all.length - 1 }) : "",
    p.key ? line + item("text", t("複製完整內容"), { note: t("文字（Markdown），可貼到別的 App"), off: empty }) : line,
    p.own ? item("remove", t("刪除"), { cls: "warn", note: t("連同裡面的每一層") })
      : p.wipe ? item("wipe", t("清空內容"), { cls: "warn", off: empty, note: t("標籤會留著，可以復原") })
      : item("remove", t("刪除"), { off: true, note: t("固定的標籤，不能刪除") }),
  ].join("");
}
export default {
  id: "tabmenu",
  setup() {
    popup({
      id: "tabmenu", label: t("這個標籤的動作"), scroller: "#marks", items,
      target: (el) => el?.closest?.("#marks button[data-go]")?.dataset.go ?? "",
      mark: (path) => $(`#marks [data-go="${CSS.escape(path)}"]`),
      run: (m, path) => { const p = page(path); if (p) acts[m]?.(p); },
    });
  },
};
