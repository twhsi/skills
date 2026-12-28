// 後端：存在這個瀏覽器。文字放 localStorage（格式與線上版相同，舊資料直接讀得到）；
// 圖片太大，放 IndexedDB。對畫面和備份來說都是同一份清單。
import { PREFIX } from "../kernel/dom.js";
import { t } from "../kernel/i18n.js";

const BIG = /^visual:/, SHELF = "docs";
let db, tell = null;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open("dailyfrog-web", 1);
  r.onupgradeneeded = () => r.result.createObjectStore(SHELF);
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
}));
async function shelf(mode, fn) {
  const d = await open();
  return new Promise((ok, no) => { const x = d.transaction(SHELF, mode), r = fn(x.objectStore(SHELF)); x.oncomplete = () => ok(r?.result); x.onerror = x.onabort = () => no(x.error); });
}
async function pictures() {
  const [keys, all] = await Promise.all([shelf("readonly", (s) => s.getAllKeys()), shelf("readonly", (s) => s.getAll())]);
  return keys.map((k, i) => [k, all[i]]);
}
const radio = "BroadcastChannel" in self ? new BroadcastChannel("dailyfrog-web") : null;
const say = (key) => () => radio?.postMessage(key);

export const localBackend = {
  id: "local",
  label: [t("已存在這個瀏覽器"), t("已儲存")],
  async read() {
    const rows = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(PREFIX)) try { rows.push([k.slice(PREFIX.length), JSON.parse(localStorage.getItem(k))]); } catch { /* 不是 JSON 的是偏好設定，或壞掉的一頁 */ }
    }
    // 圖片讀不到或太慢時，文字先出來，圖片晚點補上
    let late = false;
    const pics = pictures().catch(() => []).then((p) => { if (late) p.forEach(([k, v]) => tell?.(k, v)); return p; });
    return rows.concat(await Promise.race([pics, new Promise((ok) => setTimeout(() => { late = true; ok([]); }, 1500))]));
  },
  write: (key, doc) => (BIG.test(key) ? shelf("readwrite", (s) => s.put(doc, key)).then(say(key)) : localStorage.setItem(PREFIX + key, JSON.stringify(doc))),
  remove: (key) => (BIG.test(key) ? shelf("readwrite", (s) => s.delete(key)).then(say(key)) : localStorage.removeItem(PREFIX + key)),
  /** 另一個分頁改了內容。 */
  watch(fn) {
    tell = fn;
    if (radio) radio.onmessage = (e) => shelf("readonly", (s) => s.get(e.data)).then((v) => fn(e.data, v ?? null), () => {});
    addEventListener("storage", (e) => {
      if (!e.key) return fn(null);
      if (!e.key.startsWith(PREFIX)) return;
      let value = null;
      if (e.newValue) try { value = JSON.parse(e.newValue); } catch { return; }
      fn(e.key.slice(PREFIX.length), value);
    });
  },
};
