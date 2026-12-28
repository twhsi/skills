// 章節「日」：青蛙、八個時段、日記，以及「現在」與跨過午夜。
import { fmtDate, addDays, isoWeek, weekStart, KEY } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc, icon, FROG, MARK, prefs } from "../kernel/dom.js";
import { ui, docKey, doc, cell, step, go, render, drawNav, markMore, dropHints, textOf } from "../kernel/view.js";
import { t, md, longDate, weekday, shortDay } from "../kernel/i18n.js";

export const SLOTS = [["晨間", "06–09"], ["上午", "09–12"], ["中午", "12–13"], ["下午一", "13–15"], ["今日", ""], ["下午二", "15–18"], ["傍晚", "18–19"], ["晚上", "19–21"], ["日記", "自由書寫"]].map(([a, b]) => [t(a), b && t(b)]);
export const today = () => fmtDate(new Date());
export const dayName = (id) => (id === today() ? t("今日") : t("當日"));
let shownToday = today();
/** 「今天的青蛙」預設不顯示，在「工具」裡打開。隱藏時內容仍然留著，備份也照樣包含。 */
export const frogOn = () => prefs.get("frog") === "1";

/** 現在是哪個時段；21:00–06:00 沒有。 */
function nowSlot() {
  const h = new Date().getHours();
  return h < 6 ? null : [[9, "0"], [12, "1"], [13, "2"], [15, "3"], [18, "5"], [19, "6"], [21, "7"]].find(([end]) => h < end)?.[1] ?? null;
}
const isNow = (sel) => ui.id === today() && sel === nowSlot();

/** 做完幾件，只算這一天有勾選框的行。 */
function done() { const all = doc().c.flatMap((t) => t.split("\n")).map((l) => l.match(MARK)).filter(Boolean); return [all.filter((m) => m[2] !== " ").length, all.length]; }
function progress() {
  const [n, all] = done();
  return `<div class="prog" ${all ? "" : "hidden"}><span>${t("做完 {0}／{1}", n, all)}</span><i aria-hidden="true"><b style="transform:scaleX(${all ? n / all : 0})"></b></i></div>`;
}
/** 就地改數字，進度條才會滑過去。 */
function drawProgress() {
  const el = $(".prog"); if (!el) return;
  const [n, all] = done();
  el.hidden = !all; el.firstChild.textContent = `${t("做完 {0}／{1}", n, all)}`; $(".prog b").style.transform = `scaleX(${all ? n / all : 0})`;
}
function head() {
  return `<div class="head"><div class="when"><h1>${longDate(ui.id)}${icon("cal")}<small>${ui.id.startsWith(today().slice(0, 4)) ? "" : t("{0} 年　", ui.id.slice(0, 4))}${weekday(ui.id)}</small></h1><input type="date" id="date" value="${ui.id}" aria-label="${t("選擇日期")}" title="${t("選擇日期")}"></div>${progress()}
    ${step("day/" + addDays(ui.id, -1), "day/" + addDays(ui.id, 1), "天")}</div>`;
}

/* ---------- 本週日記：一頁看七天，格子的名字就是日期 ---------- */
const diary = () => ui.page === "diary";
const week = () => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(ui.id, i)); // 這一頁的 ui.id 是星期一
const entry = (date) => store.get("day:" + date).c[8];
function diaryPage() {
  const no = +isoWeek(ui.id).slice(6), cur = weekStart(isoWeek(today())), y = isoWeek(ui.id).slice(0, 4), to = (d) => `day/${d}/diary`;
  return `<div class="head"><h1>${t("第 {0} 週日記", no)}<small>${y === today().slice(0, 4) ? "" : t("{0} 年　", y)}${md(ui.id)}–${md(addDays(ui.id, 6))}</small></h1>${step(to(addDays(ui.id, -7)), to(addDays(ui.id, 7)), "週", ui.id === cur ? "" : t("回本週"), to(cur))}</div>
    <div class="fill"><div class="grid diaries">${week().map((d) => chapter.cell(d)).join("")}</div></div>`;
}

const chapter = {
  id: "day", name: "日",
  route([a, b]) {
    ui.id = KEY.test("day:" + a) ? a : today(); ui.page = b === "diary" ? b : "";
    if (diary()) ui.id = weekStart(isoWeek(ui.id));
  },
  key: () => "day:" + ui.id,
  keyOf: (sel) => (diary() ? "day:" + sel : undefined),
  pages: () => [...[["昨天", -1], ["今天", 0], ["明天", 1]].map(([label, n]) => { const d = addDays(today(), n); return { go: "day/" + d, label: t(label), on: !diary() && ui.id === d }; }),
    { go: `day/${weekStart(isoWeek(today()))}/diary`, label: t("本週日記"), on: diary() }],
  rows: diary,
  order: () => (diary() ? week() : [..."012345678"]),
  /** 換週時留在同一個星期幾。 */
  start() {
    if (!diary()) return (ui.id === today() && nowSlot()) || "4";
    if (KEY.test("day:" + ui.sel)) return addDays(ui.id, (new Date(ui.sel + "T12:00").getDay() + 6) % 7);
    return week().includes(today()) ? today() : ui.id;
  },
  text: (sel) => (diary() ? entry(sel) : doc().c[+sel]),
  put(d, sel, text) { d.c[diary() ? 8 : +sel] = text; },
  written: () => { const d = doc(); return (frogOn() && !!d.f) || d.c.some((t) => t.trim()); },
  /** 整頁還沒寫時，在格子裡放一句引導。只畫出來，不存。 */
  hint(sel) {
    if (diary() || this.written()) return "";
    return sel === ((ui.id === today() && nowSlot()) || "0") ? t("點這裡，一行寫一件事") : sel === "8" && ui.id === today() ? t("晚上回來寫幾句") : "";
  },
  cell(sel) {
    if (diary()) return cell(sel, `${shortDay(sel)} <small>${md(sel)}</small>`, entry(sel), { cls: "diary", now: sel === today(), tag: t("今天") });
    const [name, time] = SLOTS[+sel], o = { now: isNow(sel), tag: t("現在") };
    if (sel === "4") return cell(sel, `<span>${dayName(ui.id)}</span> ${md(ui.id)}`, textOf(sel), { ...o, dots: true, cls: "mid" });
    return cell(sel, `<span>${name}${sel === "8" ? icon("pen") + "</span>" : `</span> ${time}`}`, textOf(sel), { ...o, dots: sel !== "8", cls: sel === "8" ? "diary" : "" });
  },
  left() {
    if (diary()) return diaryPage();
    const d = doc(), who = ui.id === today() ? t("今天的青蛙") : t("當天的青蛙");
    return `${head()}<div class="fill">
      ${frogOn() ? `<div class="today ${d.fd ? "done" : ""}"><label class="tick"><input type="checkbox" id="frogdone" ${d.fd ? "checked" : ""} aria-label="${t("青蛙吃掉了")}"></label>${FROG}<input type="text" id="frogtext" value="${esc(d.f)}" maxlength="200" aria-label="${who}" placeholder="${who}${t("：最該先做的事")}"></div>` : ""}
      <div class="grid day">${this.order().map((s) => this.cell(s)).join("")}</div></div>`;
  },
  note(sel) {
    if (diary()) return {
      where: `<h2>${sel === today() ? t("今天的日記") : t("日記")}<small>${longDate(sel)}　${weekday(sel)}</small></h2>`,
      placeholder: sel === today() ? t("今天有什麼值得記住？") : t("這天有什麼值得記住？"),
      more: `<button class="btn" data-go="day/${sel}" data-to="${esc(JSON.stringify({ sel: "8" }))}">${t("打開這一天")}</button>`,
    };
    const [name, time] = SLOTS[+sel];
    return { where: `<h2>${sel === "4" ? dayName(ui.id) : name}<small>${/\d/.test(time) ? time + "　" : ""}<b>${longDate(ui.id)}</b></small></h2>`, placeholder: sel === "8" ? t("今天有什麼值得記住？") : undefined };
  },
  markdown() {
    if (diary()) return `# ${t("第 {0} 週日記", +isoWeek(ui.id).slice(6))}\n\n` + week().filter((d) => entry(d).trim()).map((d) => `## ${d} ${weekday(d)}\n\n${entry(d).trim()}\n`).join("\n");
    const d = doc();
    return `# ${ui.id}\n\n${frogOn() && d.f ? `- [${d.fd ? "x" : " "}] ${t("青蛙")}：${d.f}\n\n` : ""}` + [0, 1, 2, 3, 5, 6, 7, 4, 8].filter((i) => d.c[i].trim()).map((i) => `## ${i === 4 ? dayName(ui.id) : SLOTS[i].join(" ").trim()}\n\n${d.c[i].trim()}\n`).join("\n");
  },
  type: "day",
  find(id, d, hit) {
    const date = id.replace(/-/g, "/");
    if (frogOn()) hit(d.f, "day/" + id, date + "・" + t("青蛙"), { at: "frogtext" });
    d.c.forEach((t, i) => hit(t, "day/" + id, `${date}・${i === 4 ? dayName(id) : SLOTS[i][0]}`, { sel: String(i) }));
  },
};

/** 時間往前走時只換標示，不重畫，也不碰正在輸入的欄位。 */
function tick() {
  if (today() !== shownToday) return newDay();
  if (ui.ch === "day") document.querySelectorAll(".grid.day .cell[data-cell]").forEach((c) => {
    const on = isNow(c.dataset.cell), hit = c.querySelector(".hit");
    if (c.classList.contains("now") === on) return;
    c.classList.toggle("now", on); hit.setAttribute("aria-label", (on ? t("現在，") : "") + hit.dataset.name);
  });
}
// 過了午夜，停在「今天」的人換到新的一天；正在寫的人留在原頁，只更新標示。
function newDay() {
  const was = shownToday; shownToday = today();
  const busy = ui.open || document.activeElement?.matches("textarea, input");
  if (ui.ch === "day" && diary()) return busy ? drawNav() : render();
  if (!busy) return ui.ch === "day" && ui.id === was ? go("day", shownToday) : render();
  if (ui.ch !== "day") return;
  if (document.activeElement.id !== "date") $(".head").outerHTML = head();
  $(".grid.day").innerHTML = chapter.order().map((s) => chapter.cell(s)).join(""); markMore();
}

export default {
  id: "day",
  setup() {
    app.chapter(chapter);
    app.on("counted", drawProgress);
    app.tool({ group: "look", html: () => `<div class="pick"><span>${t("今天的青蛙")}</span><div class="seg">${[["", "隱藏"], ["1", "顯示"]].map(([v, name]) => `<button data-set-frog="${v}" aria-pressed="${frogOn() === !!v}">${t(name)}</button>`).join("")}</div></div>` });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-set-frog]"); if (!b) return;
      prefs.set("frog", b.dataset.setFrog);
      document.querySelectorAll("[data-set-frog]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      render();
    });
    document.addEventListener("input", (e) => {
      const t = e.target; if (t.id !== "frogtext") return;
      store.change(docKey(), (d) => (d.f = t.value), docKey() + t.id); dropHints();
    });
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "date" && t.value) go("day", t.value);
      if (t.id !== "frogdone") return;
      store.change(docKey(), (d) => (d.fd = t.checked));
      const row = t.closest(".today"); row.classList.toggle("done", t.checked); row.classList.add("ticked");
      if (t.checked) app.emit("eaten", row);
    });
    document.addEventListener("visibilitychange", () => document.hidden || tick());
    setInterval(tick, 20000);
  },
};
