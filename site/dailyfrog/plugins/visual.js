// 視覺年計劃：一年一張圖。圖先縮小再存，只存在這個瀏覽器，也包含在備份裡。
// 每張圖存成一頁 "visual:2026"：{ img: "data:image/jpeg;base64,…" }。畫面掛在「年」這一章（year-life.js）。
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $ } from "../kernel/dom.js";
import { t } from "../kernel/i18n.js";
import { render, toast, dialog } from "../kernel/view.js";

const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/, MOST = 6e6, SIDE = 1600;
const key = (y) => "visual:" + y;
store.type(/^visual:\d{4}$/, (_, d) => ({ img: typeof d?.img === "string" && d.img.length < MOST && IMG.test(d.img) ? d.img : "" }));

const btn = (act, y, text) => `<button class="btn" data-act="${act}" data-year="${y}">${text}</button>`;
function figure(y) {
  const { img } = store.get(key(y));
  return `<figure data-drop="${y}"><figcaption><h2>${y}</h2>${img ? btn("addpic", y, t("換一張")) + btn("delpic", y, t("拿掉")) : ""}</figcaption>
    ${img ? `<button class="pic" data-act="bigpic" data-year="${y}" aria-label="${t("放大 {0} 年的圖", y)}"><img src="${img}" alt="${t("{0} 年的視覺年計劃", y)}"></button>`
      : `<button class="pic none" data-act="addpic" data-year="${y}"><b>${t("放一張 {0} 年的圖", y)}</b><span class="wide-only">${t("選一張圖片，或直接拖進來")}</span></button>`}</figure>`;
}
/** 攤開兩頁看兩年。 */
export const visualPage = (y) => `<div class="visual">${figure(y)}${figure(String(+y + 1))}</div>`;

async function shrink(file) {
  const pic = await createImageBitmap(file), k = Math.min(1, SIDE / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
  c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(pic, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86);
}
function save(y, doc, msg) {
  store.remember([[key(y), store.docs.get(key(y))]]); store.typing = "";
  store.put(key(y), doc); render(); toast(msg, true);
}
async function add(y, file) {
  let img = "";
  try { img = await shrink(file); } catch { /* 下面說明 */ }
  if (!IMG.test(img) || img.length >= MOST) return toast(t("這個檔案打不開，請換 JPG 或 PNG 圖片"));
  save(y, { img }, t("已放進 {0} 年", y));
}

export default {
  id: "visual",
  setup() {
    const pick = Object.assign(document.createElement("input"), { type: "file", id: "picfile", accept: "image/*", hidden: true });
    let year = "";
    document.body.append(pick);
    pick.addEventListener("change", () => { const f = pick.files[0]; pick.value = ""; if (f) add(year, f); });
    app.act("addpic", (b) => { year = b.dataset.year; pick.click(); });
    app.act("delpic", (b) => save(b.dataset.year, null, t("已拿掉 {0} 年的圖", b.dataset.year)));
    app.act("bigpic", (b) => dialog(`<img class="big" src="${store.get(key(b.dataset.year)).img}" alt="${t("{0} 年的視覺年計劃", b.dataset.year)}"><div class="bar"><button class="btn" data-act="closedialog" autofocus>${t("關閉")}</button></div>`));
    const spot = (e) => e.target.closest?.("[data-drop]");
    document.addEventListener("dragover", (e) => { const f = spot(e); document.querySelectorAll(".over").forEach((x) => x !== f && x.classList.remove("over")); if (f && e.dataTransfer.types.includes("Files")) { e.preventDefault(); f.classList.add("over"); } });
    document.addEventListener("drop", (e) => { const f = spot(e), file = e.dataTransfer?.files[0]; $(".over")?.classList.remove("over"); if (f && file) { e.preventDefault(); add(f.dataset.drop, file); } });
  },
};
