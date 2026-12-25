// 筆跡：剛打的字像用筆寫上去，墨水沿著筆畫走，寫完再慢慢乾。
// 字型沒有筆順資料。做法是把字畫成小圖，分出一筆一筆，再由左上往右下、順著每一筆算出每一點什麼時候沾到墨。
// 所以筆順是推算的，不一定和課本相同。
//   書寫區　　　　　　字畫在 #mirror 上；textarea 留著游標、選取和輸入法
//   青蛙、標題、六弦　　先遮住剛打的字，在原位寫一次，寫完就拿掉
// 只有打字會動：貼上、復原、勾選、換格都直接出現。沒裝這個插件時，字由 textarea 自己顯示。
import { app } from "../kernel/host.js";
import { $, esc } from "../kernel/dom.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const TYPED = new Set(["insertText", "insertCompositionText", "insertFromComposition", "insertReplacementText"]);
const HAN = /\p{Script=Han}/u, STILL = /[\s\u3100-\u312f\u31a0-\u31bfˊˇˋ˙]/u; // 注音還沒選字，先不動
const DRY = 1100, MOST = 40, WAIT = 700; // WAIT：等字型下載最多多久

/** 哪一段是新的。游標後面的字一定是舊的，重複的字才不會認錯。 */
function changed(old, now, caret) {
  let z = 0, a = 0;
  while (z < now.length - caret && z < old.length && old[old.length - 1 - z] === now[now.length - 1 - z]) z++;
  while (a < old.length - z && a < now.length - z && old[a] === now[a]) a++;
  return { a, oldEnd: old.length - z, end: now.length - z };
}
/** 一次進來好幾個字（輸入法選完字）就依序寫，最後一個字在 0.8 秒內下筆。 */
function strokes(text, from) {
  const list = [...text], fresh = list.filter((c) => !STILL.test(c)), gap = Math.min(190, 800 / fresh.length), now = performance.now();
  if (calm.matches || !fresh.length || fresh.length > MOST) return [];
  let at = from, n = 0; const out = [];
  for (const c of list) { if (!STILL.test(c)) out.push({ id: ++count, at, c, t: now + n++ * gap }); at += c.length; }
  return out;
}
let count = 0;

/* ---------- 一個字怎麼寫 ---------- */
/** 量出每一點沾到墨的時間，準備好畫布。s：欄位的樣式，x：文字起點的小數位。 */
function prepare(w, s, color, x) {
  const k = Math.min(devicePixelRatio || 1, 2), size = parseFloat(s.fontSize), pad = Math.ceil(size * 0.4), g = (w.canvas = document.createElement("canvas")).getContext("2d", { willReadFrequently: true });
  const font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.font = font;
  const m = g.measureText(w.c), up = Math.round(m.fontBoundingBoxAscent), down = Math.round(m.fontBoundingBoxDescent);
  const W = (w.canvas.width = Math.ceil((m.width + pad * 2 + 1) * k)), H = (w.canvas.height = Math.ceil((up + down + pad * 2) * k));
  w.canvas.className = "nib"; Object.assign(w.canvas.style, { width: W / k + "px", height: H / k + "px" }); w.pad = pad;
  g.scale(k, k); g.font = font; g.fillStyle = g.strokeStyle = color; g.lineJoin = "round"; const nib = parseFloat(s.webkitTextStrokeWidth) || 0; g.lineWidth = nib || 1;
  g.fillText(w.c, pad + x, pad + up); if (nib) g.strokeText(w.c, pad + x, pad + up);
  const img = g.getImageData(0, 0, W, H), a = img.data, when = new Float32Array(W * H).fill(-1), near = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
  // 分出一筆一筆（連在一起的算同一筆），左上的先寫
  const part = new Uint8Array(W * H), parts = [];
  for (let i = 0; i < W * H; i++) {
    if (part[i] || a[i * 4 + 3] < 90) continue;
    const dots = [i]; part[i] = 1; let left = W, top = H, first = i, best = 1e9;
    for (let n = 0; n < dots.length; n++) {
      const p = dots[n], px = p % W, py = (p / W) | 0; left = Math.min(left, px); top = Math.min(top, py);
      if (px * 0.7 + py < best) { best = px * 0.7 + py; first = p; }
      for (const d of near) { const q = p + d; if (q >= 0 && q < W * H && !part[q] && a[q * 4 + 3] >= 90) { part[q] = 1; dots.push(q); } }
    }
    parts.push({ first, key: left + top * 0.75 });
  }
  parts.sort((p, q) => p.key - q.key);
  // 墨水從起筆的地方順著筆畫流過去；下一筆等上一筆寫完
  let clock = 0;
  for (const { first } of parts) {
    let edge = [first], step = clock; when[first] = step;
    while (edge.length) { step++; const next = []; for (const p of edge) for (const d of near) { const q = p + d; if (q >= 0 && q < W * H && when[q] < 0 && a[q * 4 + 3] >= 90) { when[q] = step; next.push(q); } } edge = next; }
    clock = step + 2 * k;
  }
  // 筆畫邊緣的淡色跟著旁邊的點
  for (let n = 0; n < 2; n++) { const add = []; for (let i = W; i < W * (H - 1); i++) if (when[i] < 0 && a[i * 4 + 3]) for (const d of near) if (when[i + d] >= 0) { add.push([i, when[i + d]]); break; } for (const [i, v] of add) when[i] = v; }
  w.img = img; w.alpha = new Uint8Array(W * H).map((_, i) => a[i * 4 + 3]); w.when = when; w.end = clock; w.g = g;
  const long = clock / k; w.ms = HAN.test(w.c) ? Math.max(240, Math.min(440, 90 + long * 1.7)) : Math.max(90, Math.min(190, 50 + long * 2));
  g.clearRect(0, 0, W, H);
}
function paint(w, part) {
  const at = part * (w.end + 3), a = w.img.data;
  for (let i = 0; i < w.when.length; i++) if (w.alpha[i]) a[i * 4 + 3] = w.alpha[i] * Math.max(0, Math.min(1, (at - w.when[i]) / 2));
  w.g.putImageData(w.img, 0, 0);
}
/** 字型還沒下載完就先等，才不會先寫成別的字體。 */
function ready(w, s) {
  if (w.ok) return true;
  const font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  if (!w.asked) { w.asked = performance.now(); w.ok = document.fonts.check(font, w.c); if (!w.ok) document.fonts.load(font, w.c).catch(() => {}).then(() => { w.ok = true; w.t = Math.max(w.t, performance.now()); }); }
  return w.ok || performance.now() - w.asked > WAIT;
}
let running = 0;
const jobs = new Set(); // 正在寫的字：{ w, style, color, x, place(canvas), finish() }
function tick() {
  running = 0; const now = performance.now();
  for (const j of jobs) {
    try {
      if (now < j.w.t || !ready(j.w, j.style)) continue;
      if (!j.w.canvas) prepare(j.w, j.style, j.color, j.x);
      if (!j.w.canvas.isConnected) j.place(j.w.canvas);
      const p = (now - j.w.t) / j.w.ms;
      if (p < 1) { paint(j.w, p); continue; }
    } catch (e) { console.error("[ink]", e); }
    jobs.delete(j); j.w.over = now; j.w.canvas?.remove(); j.finish();
  }
  if (jobs.size) running ||= requestAnimationFrame(tick);
}
const start = (j) => { jobs.add(j); running ||= requestAnimationFrame(tick); };

/* ---------- 書寫區 ---------- */
let wet = [], comp = null; // 還沒乾的字：{ id, at, c, t }；組字中的範圍：{ from, to }
const live = (w, now) => !w.over || now < w.over + DRY;
const ink = {
  /** 內容變了：舊的字跟著移位，剛打的字加進來。 */
  typed(old, now, e, caret) {
    const { a, oldEnd, end } = changed(old, now, caret), t = performance.now(), by = end - oldEnd;
    wet = wet.filter((w) => live(w, t) && (w.at < a || w.at >= oldEnd)); for (const w of wet) if (w.at >= a) w.at += by;
    if (e && TYPED.has(e.inputType)) wet.push(...strokes(now.slice(a, end), a));
  },
  clear() { wet = []; },
  /** 一行裡的文字（從 base 開始）轉成 HTML。 */
  html(text, base) {
    const t = performance.now(), end = base + text.length, here = new Map(wet.filter((w) => w.at >= base && w.at < end && live(w, t)).map((w) => [w.at, w]));
    const joined = comp && comp.to > base && comp.from < end;
    if (!here.size && !joined) return esc(text);
    let out = "", plain = "", under = false, at = base;
    const flush = () => { if (plain) out += under ? `<span class="comp">${esc(plain)}</span>` : esc(plain); plain = ""; };
    for (const c of text) {
      const u = joined && at >= comp.from && at < comp.to, w = here.get(at);
      if (u !== under) { flush(); under = u; }
      if (w?.c === c) { flush(); out += `<span class="${w.over ? "wet" : "writing"}${u ? " comp" : ""}" data-w="${w.id}"${w.over ? ` style="--t:${Math.round(w.over - t)}ms"` : ""}>${esc(c)}</span>`; }
      else plain += c;
      at += c.length;
    }
    flush();
    return out;
  },
  /** 畫面換好了：還在寫的字接到新的位置，從剛才停的地方繼續。 */
  drawn() {
    const spans = new Map([...document.querySelectorAll("#mirror .writing")].map((e) => [+e.dataset.w, e]));
    for (const j of jobs) if (j.area) jobs.delete(j);
    if (!spans.size) return;
    const style = getComputedStyle($("#mirror")), color = style.getPropertyValue("--wet").trim() || style.color;
    for (const w of wet) {
      const e = spans.get(w.id); if (!e) continue;
      const k = devicePixelRatio || 1, left = e.getBoundingClientRect().left, x = w.x ?? (w.x = left - Math.floor(left * k) / k);
      start({ area: true, w, style, color, x, place: (c) => { c.style.left = -w.pad - x + "px"; c.style.top = -w.pad + "px"; e.append(c); }, finish: () => { e.style.setProperty("--t", "0ms"); e.classList.replace("writing", "wet"); } });
      if (w.canvas) jobs.forEach((j) => j.w === w && j.place(w.canvas));
    }
  },
};
/** 輸入法組字時的底線，原本由 textarea 畫，字改畫在上層後要自己補。 */
function composing(e) {
  const t = e.target; if (t.id !== "text") return;
  if (e.type === "compositionstart") comp = { from: t.selectionStart, to: t.selectionStart };
  else if (e.type === "compositionupdate") comp && (comp.to = comp.from + e.data.length);
  else { comp = null; app.emit("uninked"); }
}

/* ---------- 青蛙、標題和六弦 ---------- */
const FIELDS = "#frogtext, #title, .six textarea", before = new WeakMap();
const COPY = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "wordSpacing", "lineHeight", "fontVariantNumeric", "fontKerning", "textIndent", "padding", "borderStyle", "borderWidth", "boxSizing", "textAlign"];
let field = null; // 正在寫的欄位，一次一個
function show() { if (!field) return; const { f, set } = field; field = null; for (const j of set) { jobs.delete(j); j.w.canvas?.remove(); } f.style.mask = ""; }
/** 每個字在欄位裡的位置：用同樣字型的隱形文字量。 */
function spots(f, list) {
  const s = getComputedStyle(f), d = document.createElement("div"), one = f.matches("input"), text = document.createTextNode(f.value), r = document.createRange();
  for (const k of COPY) d.style[k] = s[k];
  Object.assign(d.style, { position: "fixed", left: 0, top: 0, visibility: "hidden", width: one ? "max-content" : f.offsetWidth + "px", whiteSpace: one ? "pre" : "pre-wrap", overflowWrap: "break-word" });
  d.append(text); document.body.append(d);
  const y = one ? (f.offsetHeight - d.offsetHeight) / 2 : -f.scrollTop;
  const out = list.map((w) => { r.setStart(text, w.at); r.setEnd(text, w.at + w.c.length); const b = r.getBoundingClientRect(); return { x: b.left - f.scrollLeft, y: b.top + y, w: b.width, h: b.height }; });
  d.remove(); return out;
}
function fieldTyped(e) {
  const f = e.target; if (!f.matches?.(FIELDS)) return;
  const old = before.get(f) ?? "", now = f.value; before.set(f, now); show();
  if (!TYPED.has(e.inputType)) return;
  const { a, end } = changed(old, now, f.selectionEnd), all = strokes(now.slice(a, end), a); if (!all.length) return;
  const at = spots(f, all), last = at.at(-1), list = all.filter((_, i) => at[i].y === last.y), box = at.filter((p) => p.y === last.y), from = Math.max(box[0].x - 2, 4), to = last.x + last.w; // 不遮到游標和欄位的框
  if (to > f.offsetWidth + 4 || box[0].x < -4) return; // 太長而捲動時直接出現
  const fill = "linear-gradient(#000 0 0)", r = f.getBoundingClientRect(), style = getComputedStyle(f), k = devicePixelRatio || 1;
  f.style.mask = `${fill} ${from}px ${last.y}px / ${to - from}px ${last.h}px no-repeat exclude, ${fill} -9px -9px / calc(100% + 18px) calc(100% + 18px) no-repeat border-box no-clip`; // 第二層放大，欄位外的焦點框才不會閃掉
  const set = new Set(); field = { f, set }; let left = list.length;
  list.forEach((w, i) => {
    const X = r.left + box[i].x, Y = r.top + box[i].y, x = X - Math.floor(X * k) / k;
    const j = { w, style, color: style.color, x, place: (c) => { Object.assign(c.style, { position: "fixed", left: X - x - w.pad + "px", top: Y - w.pad + "px" }); document.body.append(c); },
      // 先寫好的字留在原位，全部寫完才一起換回欄位自己的字
      finish: () => { if (--left) { if (w.g) { paint(w, 1); document.body.append(w.canvas); } } else show(); } };
    set.add(j); start(j);
  });
}

export default {
  id: "ink",
  setup() {
    app.ink = ink;
    for (const n of ["compositionstart", "compositionupdate", "compositionend"]) document.addEventListener(n, composing);
    document.addEventListener("focusin", (e) => { if (e.target.matches?.(FIELDS)) before.set(e.target, e.target.value); });
    document.addEventListener("input", fieldTyped);
    document.addEventListener("focusout", show);
    app.on("leaving", show); app.on("print", show); addEventListener("resize", show); document.addEventListener("scroll", show, true);
  },
};
