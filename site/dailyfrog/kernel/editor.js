// 書寫區：把「- [ ] 」顯示成方框，並讓 Enter、倒退鍵照清單的習慣走。
import { app } from "./host.js";
import { store } from "./store.js";
import { $, esc, MARK } from "./dom.js";

/* ---------- 書寫區的勾選項 ----------
   文字仍是 textarea 裡的「- [ ] 」。上面疊一層字型、寬度相同的文字，蓋住記號並畫出方框。
   裝了筆跡插件（app.ink）時，看到的字由這一層畫，textarea 的字變透明，只留游標和選取。 */
const inkHTML = (text, at) => (app.ink ? app.ink.html(text, at) : esc(text));
const lineHTML = (l, at) => {
  const m = l.match(MARK); if (!m) return inkHTML(l, at) || "<br>";
  return `<span class="mk">${m[0]}<button class="tickbox" data-tick tabindex="-1"><span class="box ${m[2] === " " ? "" : "x"}"></span></button></span><span>${inkHTML(l.slice(m[0].length), at + m[0].length)}</span>`;
};
/** 只換有變動的行，長文才不會慢。e：打字的 input 事件，其他情況不給。 */
export function mirror(e) {
  const t = $("#text"), box = $("#mirror"); if (!t) return;
  box.parentElement.classList.remove("inked"); // 中途出錯的話，字還是看得到
  const old = box.lines || [], now = t.value.split("\n");
  if (!box.lines) app.ink?.clear(); else app.ink?.typed(old.join("\n"), t.value, own ? null : e, t.selectionEnd);
  box.lines = now;
  let a = 0, z = 0;
  while (a < old.length && a < now.length && old[a] === now[a]) a++;
  while (z < old.length - a && z < now.length - a && old[old.length - 1 - z] === now[now.length - 1 - z]) z++;
  for (let i = old.length - a - z; i > 0; i--) box.children[a].remove();
  const add = document.createDocumentFragment();
  let at = now.slice(0, a).reduce((n, l) => n + l.length + 1, 0);
  for (const l of now.slice(a, now.length - z)) { const d = document.createElement("div"); d.innerHTML = lineHTML(l, at); at += l.length + 1; const m = l.match(MARK); if (m && m[2] !== " ") d.className = "done"; add.append(d); }
  box.insertBefore(add, box.children[a] || null);
  box.parentElement.classList.toggle("inked", !!app.ink);
  app.ink?.drawn();
}
/** 選字結束：重畫有組字底線的那幾行。 */
app.on("uninked", () => {
  const box = $("#mirror"); if (!box?.lines) return;
  let at = 0;
  box.lines.forEach((l, i) => { const d = box.children[i]; if (d?.querySelector(".comp")) d.innerHTML = lineHTML(l, at); at += l.length + 1; });
  app.ink?.drawn();
});
function lineAt(t, pos) {
  const v = t.value, s = pos > 0 ? v.lastIndexOf("\n", pos - 1) + 1 : 0, n = v.indexOf("\n", pos), e = n < 0 ? v.length : n, text = v.slice(s, e), m = text.match(MARK);
  return { s, e, text, m, body: s + (m ? m[0].length : 0) };
}
/** 換掉一段文字，保留瀏覽器自己的復原。這不是打字，字直接出現。 */
let own = false;
function write(t, from, to, text) {
  store.typing = ""; own = true;
  let ok = false;
  if (document.activeElement === t) { t.setSelectionRange(from, to); ok = from === to && !text ? true : document.execCommand(text ? "insertText" : "delete", false, text); }
  if (!ok) { t.setRangeText(text, from, to, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); }
  store.typing = ""; own = false;
}
export function toggleBox(button) {
  const t = $("#text"), i = [...$("#mirror").children].indexOf(button.closest("#mirror > div")), l = t.value.split("\n"), m = l[i].match(MARK);
  const at = l.slice(0, i).reduce((n, x) => n + x.length + 1, 0) + m[1].length, a = t.selectionStart, b = t.selectionEnd, y = $(".sheet").scrollTop;
  write(t, at, at + 1, m[2] === " " ? "x" : " ");
  if (document.activeElement === t) t.setSelectionRange(a, b);
  $(".sheet").scrollTop = y;
  $("#mirror").children[i]?.classList.add("ticked");
}
/** 勾選鈕：作用在游標所在的行；還沒點進書寫區時，接在最後新增一項。 */
export function toggleMarks() {
  const t = $("#text"), v = t.value;
  if (!t.dataset.used) { t.focus(); return write(t, v.length, v.length, (v && !v.endsWith("\n") ? "\n" : "") + "- [ ] "); }
  t.focus();
  const a = t.selectionStart, b = t.selectionEnd, s = lineAt(t, a).s, e = lineAt(t, b > a && v[b - 1] === "\n" ? b - 1 : b).e;
  const old = v.slice(s, e).split("\n"), many = old.length > 1, skip = (l) => many && !l.trim();
  const off = old.every((l) => MARK.test(l) || skip(l));
  const now = old.map((l) => (off ? l.replace(MARK, "") : skip(l) || MARK.test(l) ? l : l.replace(/^(\s*)(?:[-*] )?/, "$1- [ ] "))).join("\n");
  write(t, s, e, now);
  if (many) t.setSelectionRange(s, s + now.length); else { const p = Math.max(s, a + now.length - (e - s)); t.setSelectionRange(p, p); }
}

export function listenEditor() {
  /* 書寫區：Enter 接著列下一項，倒退鍵一次刪掉整個記號 */
  let soft = false, composing = false;
  /** 游標不停在被方框蓋住的記號裡。 */
  function snap() {
    const t = document.activeElement; if (t?.id !== "text" || composing || t.selectionStart !== t.selectionEnd) return;
    const l = lineAt(t, t.selectionStart); if (l.m && t.selectionStart < l.body) t.setSelectionRange(l.body, l.body);
  }
  document.addEventListener("compositionstart", () => (composing = true));
  document.addEventListener("compositionend", () => (composing = false));
  document.addEventListener("focusin", (e) => { if (e.target.id === "text") e.target.dataset.used = "1"; });
  // 點方框或勾選鈕時，焦點留在書寫區
  document.addEventListener("mousedown", (e) => { if (e.target.closest?.("[data-tick], [data-act=check]")) e.preventDefault(); });
  document.addEventListener("keydown", (e) => {
    soft = e.shiftKey;
    const t = e.target; if (t.id !== "text" || e.isComposing || e.keyCode === 229) return;
    snap();
    // 往左越過記號，直接到上一行
    if (e.key === "ArrowLeft" && !e.shiftKey && !e.metaKey && t.selectionStart === t.selectionEnd) {
      const l = lineAt(t, t.selectionStart);
      if (l.m && l.body === t.selectionStart) { e.preventDefault(); const p = l.s ? l.s - 1 : l.body; t.setSelectionRange(p, p); }
    }
  });
  document.addEventListener("beforeinput", (e) => {
    const t = e.target; if (t.id !== "text" || e.isComposing || composing || !e.cancelable) return;
    const a = t.selectionStart, b = t.selectionEnd, l = lineAt(t, a);
    if (/^insert(LineBreak|Paragraph)$/.test(e.inputType)) {
      if (!l.m || soft || a < l.body) return;
      e.preventDefault();
      if (a === b && !l.text.slice(l.m[0].length).trim()) return write(t, l.s, l.e, "");
      return write(t, a, b, "\n" + l.m[1] + " ] ");
    }
    if (a !== b) return;
    if (/^delete(Content|Word)Backward$/.test(e.inputType) && l.m && a === l.body) { e.preventDefault(); return write(t, l.s, l.body, ""); }
    if (/^delete(Content|Word)Forward$/.test(e.inputType) && a === l.e && a < t.value.length) {
      const n = lineAt(t, a + 1); if (n.m) { e.preventDefault(); write(t, a, n.body, ""); }
    }
  });
  document.addEventListener("selectionchange", snap);
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-tick]"); if (b) toggleBox(b); });
  app.act("check", toggleMarks);
}
