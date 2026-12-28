// 章節「週」：週檢視（八個主題的九宮）、週行程（七天）、六弦（六個問題）。
import { addDays, isoWeek, weekStart, shiftWeek, KEY } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { esc, narrow, FROG } from "../kernel/dom.js";
import { ui, docKey, doc, cell, step, go } from "../kernel/view.js";
import { nine, addr, board, headLine, findTree } from "../kernel/nine.js";
import { SLOTS, WD, today, dayName, frogOn } from "./day.js";

/** 週檢視的八個主題，位置和 Mac 版相同。 */
const THEMES = { "1": "本週最重要的事", "1.6": "整理多維網頁", "1.3": "整理實體收件匣", "1.7": "百年人生計劃", "1.2": "記錄庫", "1.4": "月檢視", "1.5": "紀念日", "1.1": "收件匣歸零", "1.8": "全景 GTD" };
/** 改版前的八個領域。以前寫過的週和年繼續用這一組。 */
export const DOMAINS = { "1": "本週最重要的事", "1.6": "健康", "1.3": "工作", "1.7": "財務", "1.2": "家庭", "1.4": "社群", "1.5": "內在", "1.1": "學習", "1.8": "休閒" };
const SIX = ["我的收件匣清空了嗎？", "我留下了哪些值得記住的生命片段？", "下週最重要的專案與行動是什麼？", "我的行動是否正在實現年度目標？", "這一週是否讓我更接近理想人生？", "我與重要的人，關係是否更加深厚？"];
const STRINGS = ["一弦", "二弦", "三弦", "四弦", "五弦", "六弦"];
const PAGES = [["review", "週檢視"], ["plan", "週行程"], ["six", "六弦"]];
const titles = (d) => (d.v === 2 ? THEMES : DOMAINS);
const review = () => ui.page === "review";
const days = () => narrow.matches && ui.page === "plan"; // 窄畫面的週行程是逐日清單
const full = (t) => t.split("\n").filter((l) => l.trim());

function plan() {
  const start = weekStart(ui.id);
  const day = (i) => {
    const date = addDays(start, i), d = store.get("day:" + date), md = `${+date.slice(5, 7)}/${+date.slice(8)}`, now = date === today(), wd = WD[(i + 1) % 7];
    const items = [0, 1, 2, 3, 5, 6, 7, 4].flatMap((s) => full(d.c[s]).map((l, n) => {
      const m = l.match(/^\s*[-*] \[( |x|X)\] ?(.*)$/);
      return `<div class="${m && m[1] !== " " ? "done" : ""}"><span class="slot">${n ? "" : s === 4 ? dayName(date) : SLOTS[s][0]}</span><span>${esc(m ? m[2] : l)}</span></div>`;
    }));
    const frog = frogOn() && d.f ? `<div class="frogline ${d.fd ? "done" : ""}"><span class="slot">${FROG}<span class="sr">青蛙${d.fd ? "，吃掉了" : ""}</span></span><strong>${esc(d.f)}</strong></div>` : "";
    const body = frog + items.join("") + (d.c[8].trim() ? '<div class="ghost"><span class="slot">日記</span><span>已寫</span></div>' : "");
    return `<div class="cell ${now ? "now" : ""}"><button class="hit" data-day="${date}" aria-label="打開 ${md} 週${wd}${now ? "，今天" : ""}"></button><h2>週${wd} <small>${md}</small></h2><span class="tag">今天</span><div class="body">${body || (days() ? '<span class="ghost">還沒寫</span>' : "")}</div><div class="foot"><span class="rest">還有…</span></div></div>`;
  };
  const goals = chapter.cell("goals"), reflect = chapter.cell("reflect");
  if (days()) return `<div class="grid plan days">${goals}${[0, 1, 2, 3, 4, 5, 6].map(day).join("")}${reflect}</div>`;
  return `<div class="grid plan">${day(0)}${day(1)}${day(2)}${day(3)}${goals}${day(4)}${day(5)}${day(6)}${reflect}</div>`;
}
function sixPage() {
  const d = doc(), week = [...Array(7)].map((_, i) => store.get("day:" + addDays(weekStart(ui.id), i)));
  const facts = ["先把待辦、訊息和便條看過一遍。", `這一週寫了 ${week.filter((x) => x.c[8].trim()).length} 天日記。`, `本週目標寫了 ${full(d.goals).length} 項。`,
    "對照「年」的八個領域。", frogOn() ? `這一週吃掉 ${week.filter((x) => x.f && x.fd).length} 隻青蛙。` : "翻到「百年」，看看自己寫下的方向。", "想想這週一起做事的人。"];
  return `<div class="six">${SIX.map((q, i) => `<section><h2><small>${STRINGS[i]}</small>${q}</h2><p>${facts[i]}</p><textarea id="six${i}" data-six="${i}" aria-label="${q}" placeholder="寫下回答">${esc(d.six[i].a)}</textarea>
    <div class="rate"><span>評分</span>${[1, 2, 3, 4, 5].map((s) => `<button data-rate="${i}-${s}" aria-pressed="${d.six[i].s === s}" aria-label="${s} 分">${s}</button>`).join("")}</div></section>`).join("")}</div>`;
}

const chapter = {
  ...nine,
  id: "week", name: "週", areas: (k) => (doc().v === 2 ? "" : k), first: "先寫這週最重要的一件事",
  defaults: () => titles(doc()),
  route([a, b, c]) { ui.id = KEY.test("week:" + a) ? a : isoWeek(today()); ui.page = ["plan", "six"].includes(b) ? b : "review"; ui.root = addr(c); },
  key: () => "week:" + ui.id,
  at: (root) => ["week", ui.id, "review", root],
  pages: () => PAGES.map(([p, label]) => ({ go: `week/${ui.id}/${p}`, label, on: ui.page === p })),
  tree: review,
  wide: () => (ui.page === "six" ? "both" : false),
  rows: days,
  order() { return review() ? nine.order() : ["goals", "reflect"]; },
  start: () => (ui.page === "plan" ? "goals" : ui.root),
  text: (sel) => (sel === "goals" || sel === "reflect" ? doc()[sel] : nine.text(sel)),
  put(d, sel, text) { if (sel === "goals" || sel === "reflect") d[sel] = text; else nine.put(d, sel, text); },
  hint(sel) { return sel === "goals" ? "這週想完成什麼？" : sel === "reflect" ? "週末回來寫" : nine.hint.call(this, sel); },
  written() { return review() && nine.written.call(this); },
  refresh: () => review() && nine.refresh(),
  cell(sel) {
    if (sel === "goals") return cell(sel, "本週目標", doc().goals, { dots: true, cls: "mid" });
    if (sel === "reflect") return cell(sel, "本週評估・感想・對策", doc().reflect);
    return nine.cell(sel);
  },
  note(sel) {
    if (review()) return nine.note(sel);
    return { where: `<h2>${sel === "goals" ? "本週目標" : "本週評估"}<small>${sel === "goals" ? "" : "感想・對策　"}第 ${+ui.id.slice(6)} 週</small></h2>` };
  },
  left() {
    const s = weekStart(ui.id), md = (x) => +x.slice(5, 7) + "/" + +x.slice(8), y = ui.id.slice(0, 4), cur = isoWeek(today()), to = (w) => `week/${w}${review() ? "" : "/" + ui.page}`;
    return `${headLine(`第 ${+ui.id.slice(6)} 週`, { plain: !review(), small: `<small>${y === cur.slice(0, 4) ? "" : y + " 年　"}${md(s)}–${md(addDays(s, 6))}</small>`, step: step(to(shiftWeek(ui.id, -1)), to(shiftWeek(ui.id, 1)), "週", ui.id === cur ? "" : "回本週", to(cur)) })}
      <div class="fill">${ui.page === "plan" ? plan() : ui.page === "six" ? sixPage() : board()}</div>`;
  },
  markdown() {
    const d = doc();
    if (ui.page === "plan") return `# ${ui.id} 週行程\n\n## 本週目標\n\n${d.goals}\n\n## 本週評估\n\n${d.reflect}\n`;
    if (ui.page === "six") return `# ${ui.id} 六弦\n\n` + SIX.map((q, i) => `## ${q}${d.six[i].s ? `（${d.six[i].s} 分）` : ""}\n\n${d.six[i].a}\n`).join("\n");
    return nine.markdown();
  },
  type: "week",
  find(id, d, hit) {
    const name = `${id.slice(0, 4)} 年第 ${+id.slice(6)} 週`;
    hit(d.goals, `week/${id}/plan`, name + "・本週目標", { sel: "goals" });
    hit(d.reflect, `week/${id}/plan`, name + "・本週評估", { sel: "reflect" });
    d.six.forEach((s, i) => hit(s.a, `week/${id}/six`, `${name}・${STRINGS[i]}`, { at: "six" + i }));
    findTree(d.n, `week/${id}/review`, name, titles(d), hit);
  },
};

export default {
  id: "week", needs: ["day"],
  setup() {
    app.chapter(chapter);
    document.addEventListener("input", (e) => { const t = e.target; if (t.dataset.six) store.change(docKey(), (d) => (d.six[+t.dataset.six].a = t.value), docKey() + t.id); });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.day) return go("day", b.dataset.day);
      if (!b.dataset.rate) return;
      const [i, s] = b.dataset.rate.split("-").map(Number);
      store.change(docKey(), (d) => (d.six[i].s = d.six[i].s === s ? 0 : s));
      const now = doc().six[i].s;
      document.querySelectorAll(`[data-rate^="${i}-"]`).forEach((r) => r.setAttribute("aria-pressed", now === +r.dataset.rate.slice(2)));
    });
  },
};
