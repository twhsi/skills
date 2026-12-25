// 後端：存在這個瀏覽器（localStorage）。格式與線上版相同，舊資料直接讀得到。
import { PREFIX } from "../kernel/dom.js";

export const localBackend = {
  id: "local",
  label: ["已存在這個瀏覽器", "已儲存"],
  read() {
    const rows = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(PREFIX)) try { rows.push([k.slice(PREFIX.length), JSON.parse(localStorage.getItem(k))]); } catch { /* 不是 JSON 的是偏好設定，或壞掉的一頁 */ }
    }
    return rows;
  },
  write: (key, doc) => localStorage.setItem(PREFIX + key, JSON.stringify(doc)),
  remove: (key) => localStorage.removeItem(PREFIX + key),
  /** 另一個分頁改了內容。 */
  watch(fn) {
    addEventListener("storage", (e) => {
      if (!e.key) return fn(null);
      if (!e.key.startsWith(PREFIX)) return;
      let value = null;
      if (e.newValue) try { value = JSON.parse(e.newValue); } catch { return; }
      fn(e.key.slice(PREFIX.length), value);
    });
  },
};
