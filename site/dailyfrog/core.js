// 不碰畫面的部分：日期、格位、資料檢查。測試在 core.test.mjs。
export const KEY = /^(day:\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])|week:\d{4}-W(0[1-9]|[1-4]\d|5[0-3])|board:[a-z0-9]{1,40}|year:\d{4}|life)$/;
export const ADDR = /^1(\.[1-8]){0,12}$/;

const p2 = (n) => String(n).padStart(2, "0");
/** 使用者當地的日期，不是 UTC。 */
export const fmtDate = (d) => `${String(d.getFullYear()).padStart(4, "0")}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const noon = (s) => new Date(s + "T12:00");
export function addDays(s, n) { const d = noon(s); d.setDate(d.getDate() + n); return fmtDate(d); }
/** ISO 週：週一開始，含星期四的那一年。 */
export function isoWeek(s) {
  const thu = noon(addDays(s, 3 - ((noon(s).getDay() + 6) % 7))), first = new Date(thu.getFullYear(), 0, 1, 12);
  return `${thu.getFullYear()}-W${p2(1 + Math.floor(Math.round((thu - first) / 864e5) / 7))}`;
}
export function weekStart(w) {
  const jan4 = `${w.slice(0, 4)}-01-04`;
  return addDays(jan4, -((noon(jan4).getDay() + 6) % 7) + (+w.slice(6) - 1) * 7);
}
export const shiftWeek = (w, n) => isoWeek(addDays(weekStart(w), n * 7));

/** 畫面由左到右、由上到下的九個地址，順序與 Mac 版相同。 */
export const childAddrs = (a) => [6, 3, 7, 2, 0, 4, 5, 1, 8].map((n) => (n ? `${a}.${n}` : a));
export const parentAddr = (a) => (a.includes(".") ? a.slice(0, a.lastIndexOf(".")) : "1");

/** 週檢視和年在 2026-12-28 換過標題與位置。v: 2 是新的排法；
 *  外圍已經有內容、又沒有記號的，是改版前寫的，整頁維持原本的排法。 */
const layout = (d, n) => (d.v === 2 || !Object.entries(n).some(([a, x]) => a !== "1" && (x.t || x.b || x.c)) ? { v: 2 } : {});
const str = (v) => (typeof v === "string" ? v.slice(0, 200000) : "");
/** 任何來源的一頁都先整理成固定形狀，缺的補空白、不認得的丟掉。 */
export function cleanDoc(key, d) {
  d = d && typeof d === "object" ? d : {};
  if (key.startsWith("day:")) return { c: Array.from({ length: 9 }, (_, i) => str(d.c?.[i])), f: str(d.f), fd: d.fd === true };
  const n = {};
  for (const [a, v] of Object.entries(d.n && typeof d.n === "object" ? d.n : {})) if (ADDR.test(a) && v && typeof v === "object") n[a] = /^[1-8]$/.test(v.c) ? { t: str(v.t), b: str(v.b), c: v.c } : { t: str(v.t), b: str(v.b) };
  if (key.startsWith("week:")) return { n, goals: str(d.goals), reflect: str(d.reflect), six: Array.from({ length: 6 }, (_, i) => ({ a: str(d.six?.[i]?.a), s: [1, 2, 3, 4, 5].includes(d.six?.[i]?.s) ? d.six[i].s : 0 })), ...layout(d, n) };
  if (key.startsWith("board:")) return { n, at: Number.isFinite(d.at) ? d.at : 0 };
  if (key.startsWith("year:")) return { n, ...layout(d, n) };
  return { n };
}
/** 把一週的週檢視（每一層的字、標題、顏色和排法）整份抄到另一週；本週目標、評估、六弦不動。 */
export function carryReview(from, to) {
  to.n = structuredClone(from.n);
  if (from.v === 2) to.v = 2; else delete to.v;
}
/** 週檢視是不是還沒寫。打過字又刪掉的格子會留下預設標題（preset），也算空白。 */
export const blankReview = (d, preset = new Set()) => Object.values(d.n).every((v) => blankNode(v) || (preset.has(v.t) && !v.b.trim() && !v.c));
/** 比 id 早、週檢視有內容的最近一週；沒有就是空字串。 */
export const lastReview = (docs, id, preset) => [...docs].filter(([k, d]) => k.startsWith("week:") && k < "week:" + id && !blankReview(d, preset)).map(([k]) => k.slice(5)).sort().pop() ?? "";
export function readBackup(text) {
  const x = JSON.parse(text);
  if (x?.app !== "dailyfrog-web" || x.version !== 1 || !x.docs || typeof x.docs !== "object") throw new Error("not a Dailyfrog web backup");
  const docs = {};
  for (const [k, d] of Object.entries(x.docs)) if (KEY.test(k)) docs[k] = cleanDoc(k, d);
  if (!Object.keys(docs).length) throw new Error("empty backup");
  return { docs, savedAt: str(x.savedAt).slice(0, 10) };
}
export function toggleLine(text, i) {
  const l = text.split("\n");
  if (l[i] !== undefined) l[i] = l[i].replace(/^(\s*[-*] \[)( |x|X)(\])/, (_, a, m, b) => a + (m === " " ? "x" : " ") + b);
  return l.join("\n");
}
export function treeMarkdown(root, node, has, depth = 1) {
  const n = node(root), kids = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `${root}.${i}`);
  return `${"#".repeat(Math.min(depth, 6))} ${n.t || root}\n\n${n.b.trim() ? n.b.trim() + "\n\n" : ""}` +
    kids.filter((k) => node(k).t || node(k).b || has(k)).map((k) => treeMarkdown(k, node, has, depth + 1)).join("");
}

/* 右鍵選單用：一格連同底下每一層，鍵改成以 "1" 開頭的相對位置，才能搬到別格、別頁。 */
const under = (k, a) => k === a || k.startsWith(a + ".");
export const blankNode = (v) => !v || (!v.t?.trim() && !v.b?.trim() && !v.c);
export function takeTree(n, a) {
  const out = {};
  for (const [k, v] of Object.entries(n)) if (under(k, a) && !blankNode(v)) out["1" + k.slice(a.length)] = { ...v };
  return out;
}
export function dropTree(n, a) { for (const k of Object.keys(n)) if (under(k, a)) delete n[k]; }
/** 放到 base 之後，最深的一格是否還在 12 層之內。 */
export const fitsAt = (tree, base) => Object.keys(tree).every((r) => ADDR.test(base + r.slice(1)));
export function putTree(n, base, tree) { for (const [r, v] of Object.entries(tree)) n[base + r.slice(1)] = { ...v }; }
/** 兩格連同各自的下層互換。 */
export function swapTrees(n, a, b) {
  const x = takeTree(n, a), y = takeTree(n, b);
  dropTree(n, a); dropTree(n, b); putTree(n, b, x); putTree(n, a, y);
}
