// 下載備份、從備份還原、全部清除。檔案格式與線上版相同（version 1）。
import { fmtDate } from "../core.js";
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, esc } from "../kernel/dom.js";
import { dialog, closeDialog, toast, readHash, render, go } from "../kernel/view.js";
import { t } from "../kernel/i18n.js";

/** 看不懂就丟出錯誤；不認得的頁略過。 */
export function read(text) {
  const x = JSON.parse(text);
  if (x?.app !== "dailyfrog-web" || x.version !== 1 || !x.docs || typeof x.docs !== "object") throw new Error("not a Dailyfrog web backup");
  const docs = Object.fromEntries(Object.entries(x.docs).filter(([k]) => store.valid(k)).map(([k, d]) => [k, store.clean(k, d)]));
  if (!Object.keys(docs).length) throw new Error("empty backup");
  return { docs, savedAt: typeof x.savedAt === "string" ? x.savedAt.slice(0, 10) : "" };
}
function download() {
  const blob = new Blob([JSON.stringify({ app: "dailyfrog-web", version: 1, savedAt: new Date().toISOString(), docs: Object.fromEntries(store.docs) }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `Dailyfrog-${t("備份")}-${fmtDate(new Date())}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast(t("備份已下載"));
}
async function restore(file) {
  let found;
  try { found = read(await file.text()); } catch { return toast(t("看不懂這個檔案，請選 Dailyfrog 網頁版的備份")); }
  const keys = Object.keys(found.docs), same = keys.filter((k) => store.docs.has(k)).length;
  dialog(`<h2>${t("還原這份備份？")}</h2><p>${t("備份裡有 {0} 頁。", keys.length)}${found.savedAt ? t("存於 {0}。", esc(found.savedAt)) : ""}</p><p>${same ? t("其中 {0} 頁你現在也有，會換成備份的內容。", same) : t("不會蓋掉現在的任何一頁。")}${t("其他頁保持不變。")}</p><div class="bar"><button class="btn" data-act="closedialog">${t("取消")}</button><button class="btn main" id="dorestore">${t("還原")}</button></div>`);
  $("#dorestore").onclick = () => {
    store.remember(keys.map((k) => [k, store.docs.get(k)])); store.typing = "";
    for (const k of keys) store.put(k, found.docs[k]);
    closeDialog(); readHash(); render(); toast(t("已還原 {0} 頁", keys.length), true);
  };
}
const real = () => store.backend.id !== "demo";

export default {
  id: "backup",
  setup() {
    app.act("backup", download);
    app.act("restore", () => $("#file").click());
    app.act("wipe", () => dialog(`<h2>${t("清除全部內容？")}</h2><p>${t("這個瀏覽器裡的 {0} 頁會全部刪除。關閉網頁後就無法復原，建議先下載備份。", store.docs.size)}</p><div class="bar"><button class="btn" data-act="backup" data-stay>${t("先下載備份")}</button><button class="btn" data-act="closedialog">${t("取消")}</button><button class="btn warn" data-act="dowipe">${t("全部刪除")}</button></div>`));
    app.act("dowipe", () => { store.remember([...store.docs]); store.typing = ""; for (const k of [...store.docs.keys()]) store.put(k, null); go("day"); toast(t("已清除"), true); });
    app.tool(
      { group: "data", act: "backup", label: t("下載備份"), note: t("把所有內容存成一個檔案"), when: real },
      { group: "data", act: "restore", label: t("從備份還原"), note: t("換電腦或換瀏覽器時使用"), when: real },
      { group: "danger", act: "wipe", label: t("清除這個瀏覽器裡的全部內容"), when: real },
    );
    document.addEventListener("change", (e) => { const t = e.target; if (t.id === "file" && t.files[0]) { restore(t.files[0]); t.value = ""; } });
  },
};
