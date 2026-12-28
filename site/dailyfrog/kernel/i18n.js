// 介面語言：繁體中文、简体中文、English、日本語。
// 程式裡直接寫繁體中文：t("第 {0} 週", 53)。其他語言的對照在 lang.js，選了別的語言才下載；查不到就用繁體。
// 換語言會重新載入網頁（內容每打一個字就存好了），所以各插件可以在最上層就用 t()。
import { root, prefs, PREFIX } from "./dom.js";

export const LANGS = { "zh-Hant": "繁體中文", "zh-Hans": "简体中文", en: "English", ja: "日本語" };
function known(s) {
  s = (s || "").toLowerCase();
  if (s.startsWith("zh")) return /hans|cn|sg|my/.test(s) ? "zh-Hans" : "zh-Hant";
  return s.startsWith("ja") ? "ja" : s.startsWith("en") ? "en" : null;
}
/** 網址的 ?lang= 優先，再來是選過的。加入四種語言之前就在用的人維持繁體；第一次來的人看瀏覽器的語言。 */
function pick() {
  const url = new URL(location.href), asked = known(url.searchParams.get("lang"));
  if (asked) { url.searchParams.delete("lang"); history.replaceState(history.state, "", url); }
  let l = asked ?? known(prefs.get("lang"));
  if (!l) {
    let used = false;
    try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(PREFIX)) used = true; } catch { /* 存不了就看瀏覽器 */ }
    l = used ? "zh-Hant" : (navigator.languages ?? [navigator.language]).map(known).find(Boolean) ?? "en";
  }
  prefs.set("lang", l);
  return l;
}
export const lang = (root.lang = pick());
const col = { "zh-Hans": 1, en: 2, ja: 3 }[lang] ?? 0;
let words = new Map();
/** 說明頁整段換掉；繁體寫在 tools.js。 */
export let helpText = "";
if (col) try {
  const m = await import("../lang.js");
  words = new Map(m.ROWS.map((r) => [r[0], r[col]])); helpText = m.HELP[lang];
} catch (e) { console.error("[lang]", e); }

export const t = (s, ...a) => (words.get(s) ?? s).replace(/\{(\d)\}/g, (_, i) => a[i] ?? "");
export function setLang(l) { prefs.set("lang", l); location.reload(); }

/* ---------- 日期 ---------- */
const at = (id) => new Date(id + "T12:00"), said = (id, o) => new Intl.DateTimeFormat(lang, o).format(at(id));
/** 12/28 */
export const md = (id) => `${+id.slice(5, 7)}/${+id.slice(8)}`;
/** 12 月 28 日、Dec 28 */
export const longDate = (id) => (lang === "en" ? said(id, { month: "short", day: "numeric" }) : lang === "ja" ? `${+id.slice(5, 7)}月${+id.slice(8)}日` : `${+id.slice(5, 7)} 月 ${+id.slice(8)} 日`);
/** 星期一、Monday */
export const weekday = (id) => said(id, { weekday: "long" });
/** 週一、Mon、月 */
export const shortDay = (id) => (lang === "zh-Hant" ? "週" : lang === "zh-Hans" ? "周" : "") + (lang.startsWith("zh") ? "日一二三四五六"[at(id).getDay()] : said(id, { weekday: "short" }));
